// API das mesas (Vercel Serverless + Upstash Redis REST).
// Chaves: sala:<slug>:meta (JSON), sala:<slug>:fichas (hash id -> JSON), sala:<slug>:log (lista).
const crypto = require('crypto');
const env = process.env;
const pick = (re, ex) => { const k = Object.keys(env).find((n) => re.test(n) && !(ex && ex.test(n))); return k ? env[k] : undefined; };
// Aceita KV_*, UPSTASH_* ou qualquer prefixo personalizado (ex.: STORAGE_REST_API_URL).
let URL_ = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || pick(/_REST_API_URL$|_REST_URL$/);
const TOK = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || pick(/_REST_API_TOKEN$|_REST_TOKEN$/, /READ_ONLY/);
if (URL_ && !/^https?:\/\//.test(URL_)) URL_ = 'https://' + URL_;
const SECRET = env.SALA_SECRET || TOK || '';
const OKC = /^[\w\-]{3,40}$/;
const OKI = /^[\w\-]{4,40}$/;
const TTL = 7776000; // 90 dias

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOK }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const eq = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const rand = (n) => crypto.randomBytes(n).toString('hex');
const tokenDe = (c, v, jid) => crypto.createHmac('sha256', SECRET).update(c + ':' + v + ':' + jid).digest('hex');
const hashSenha = (s, salt) => crypto.scryptSync(String(s), salt, 32).toString('hex');
const meta = async (c) => { const m = await redis(['GET', 'sala:' + c + ':meta']); return m ? JSON.parse(m) : null; };
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

async function limite(req, c) { // 10 tentativas de senha por minuto por IP e mesa
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
  const k = 'tent:' + c + ':' + ip;
  const n = await redis(['INCR', k]);
  if (n === 1) await redis(['EXPIRE', k, 60]);
  return n <= 10;
}

module.exports = async (req, res) => {
  try {
    const q = req.query || {};
    if (req.method === 'GET' && q.status) { // diagnóstico: abra /api/mesa?status=1
      let ping = 'não testado';
      if (URL_ && TOK) { try { ping = await redis(['PING']); } catch (e) { ping = 'erro: ' + String(e.message || e).slice(0, 120); } }
      return res.status(200).json({ api: 'ok', banco_configurado: !!(URL_ && TOK), url_do_banco: !!URL_, token_do_banco: !!TOK, ping });
    }
    if (!URL_ || !TOK) return res.status(500).json({ erro: 'Banco não configurado: conecte o Upstash Redis ao projeto e faça um novo deploy' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    // ---- criar / entrar (sem token)
    if (req.method === 'POST' && (b.acao === 'criar' || b.acao === 'entrar')) {
      const c = String(b.sala || '').toLowerCase();
      const senha = String(b.senha || '').slice(0, 60);
      if (!OKC.test(c)) return res.status(400).json({ erro: 'Nome de mesa inválido' });
      if (senha.length < 4) return res.status(400).json({ erro: 'senha_curta' });
      const jid = /^[0-9a-f]{12}$/.test(String(b.jid || '')) ? String(b.jid) : rand(6); // reaproveita a identidade do aparelho
      if (b.acao === 'criar') {
        const salt = rand(8);
        const m = { v: rand(8), salt, hash: hashSenha(senha, salt), dono: rand(16), nome: String(b.nome || c).slice(0, 40), t: Date.now() };
        const ok = await redis(['SET', 'sala:' + c + ':meta', JSON.stringify(m), 'NX', 'EX', TTL]);
        if (!ok) return res.status(409).json({ erro: 'existe' });
        return res.status(200).json({ ok: true, token: tokenDe(c, m.v, jid), jid, dono: m.dono, nome: m.nome });
      }
      const m = await meta(c);
      if (!m) return res.status(404).json({ erro: 'sala_inexistente' });
      if (!(await limite(req, c))) return res.status(429).json({ erro: 'muitas' });
      if (!eq(hashSenha(senha, m.salt), m.hash)) return res.status(401).json({ erro: 'senha' });
      const mestre = b.dono && eq(String(b.dono), m.dono);
      return res.status(200).json({ ok: true, token: tokenDe(c, m.v, jid), jid, nome: m.nome, dono: mestre ? m.dono : undefined });
    }

    // ---- demais ações exigem token + jid
    const c = String(q.sala || b.sala || '').toLowerCase();
    if (!OKC.test(c)) return res.status(400).json({ erro: 'Nome de mesa inválido' });
    const m = await meta(c);
    if (!m) return res.status(404).json({ erro: 'sala_inexistente' });
    const jid = String(req.headers['x-jid'] || '');
    if (!/^[0-9a-f]{12}$/.test(jid) || !eq(req.headers['x-token'] || '', tokenDe(c, m.v, jid))) return res.status(401).json({ erro: 'token' });
    const mestre = !!req.headers['x-dono'] && eq(req.headers['x-dono'], m.dono);
    const key = 'sala:' + c + ':fichas';
    const renova = () => Promise.all([redis(['EXPIRE', key, TTL]), redis(['EXPIRE', 'sala:' + c + ':meta', TTL]), redis(['EXPIRE', 'sala:' + c + ':log', TTL])]);

    if (req.method === 'GET' && q.id) { // leitura leve de uma ficha (sincronização em tempo real)
      const id = String(q.id);
      if (!OKI.test(id)) return res.status(400).json({ erro: 'Id inválido' });
      const o = parse(await redis(['HGET', key, id]));
      if (!o || (!mestre && o.jid !== jid)) return res.status(200).json({ item: null });
      return res.status(200).json({ item: Object.assign({ id }, o) });
    }

    if (req.method === 'GET') {
      const flat = (await redis(['HGETALL', key])) || [];
      let fichas = [];
      for (let i = 1; i < flat.length; i += 2) { const o = parse(flat[i]); if (o) fichas.push(Object.assign({ id: flat[i - 1] }, o)); }
      if (!mestre) fichas = fichas.filter((f) => f.jid === jid);
      fichas.sort((a, z) => String(a.resumo && a.resumo.nome).localeCompare(String(z.resumo && z.resumo.nome)));
      let log = ((await redis(['LRANGE', 'sala:' + c + ':log', 0, 49])) || []).map(parse).filter(Boolean);
      if (!mestre) log = log.filter((e) => e.jid === jid);
      return res.status(200).json({ fichas, log, mestre });
    }

    if (req.method === 'POST' && b.acao === 'salvar') {
      const id = String(b.id || '');
      const v = { resumo: b.resumo, ficha: b.ficha, jid, t: Date.now() };
      const s = JSON.stringify(v);
      if (!OKI.test(id) || s.length > 300000) return res.status(400).json({ erro: 'Dados inválidos' });
      const flat = (await redis(['HGETALL', key])) || [];
      let existente = null, meus = 0;
      for (let i = 1; i < flat.length; i += 2) {
        const o = parse(flat[i]);
        if (flat[i - 1] === id) existente = o;
        if (o && o.jid === jid) meus++;
      }
      if (existente && existente.jid !== jid && !mestre) return res.status(403).json({ erro: 'sem_permissao' });
      if (!existente && !mestre && meus >= 1) return res.status(403).json({ erro: 'limite' });
      if (existente && existente.jid !== jid) v.jid = existente.jid; // mestre editando ficha de jogador mantém o dono
      await redis(['HSET', key, id, JSON.stringify(v)]);
      await renova();
      return res.status(200).json({ ok: true, t: v.t });
    }

    if (req.method === 'POST' && b.acao === 'rolar') {
      const e = { jid, nome: String(b.nome || '').slice(0, 40), txt: String(b.txt || '').slice(0, 240), t: Date.now() };
      await redis(['LPUSH', 'sala:' + c + ':log', JSON.stringify(e)]);
      await redis(['LTRIM', 'sala:' + c + ':log', 0, 99]);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const id = String(q.id || '');
      if (!OKI.test(id)) return res.status(400).json({ erro: 'Id inválido' });
      const o = parse(await redis(['HGET', key, id]));
      if (!o) return res.status(200).json({ ok: true });
      if (o.jid !== jid && !mestre) return res.status(403).json({ erro: 'sem_permissao' });
      await redis(['HDEL', key, id]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ erro: 'Método não permitido' });
  } catch (e) {
    return res.status(500).json({ erro: String(e.message || e) });
  }
};

// Função serverless da Vercel: guarda as fichas de cada mesa no Upstash Redis (REST).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const OK = /^[\w\-]{4,40}$/;

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOK }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

module.exports = async (req, res) => {
  try {
    if (!URL_ || !TOK) return res.status(500).json({ erro: 'Banco não configurado' });
    const q = req.query || {};
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const m = String(q.m || b.m || '');
    if (!OK.test(m)) return res.status(400).json({ erro: 'Código de mesa inválido' });
    const key = 'mesa:' + m;

    if (req.method === 'GET') {
      const flat = (await redis(['HGETALL', key])) || [];
      const fichas = [];
      for (let i = 1; i < flat.length; i += 2) { try { fichas.push(Object.assign({ id: flat[i - 1] }, JSON.parse(flat[i]))); } catch (e) {} }
      fichas.sort((a, c) => String(a.resumo && a.resumo.nome).localeCompare(String(c.resumo && c.resumo.nome)));
      return res.status(200).json({ fichas });
    }
    if (req.method === 'POST') {
      const id = String(b.id || '');
      const v = JSON.stringify({ resumo: b.resumo, ficha: b.ficha, t: Date.now() });
      if (!OK.test(id) || v.length > 200000) return res.status(400).json({ erro: 'Dados inválidos' });
      await redis(['HSET', key, id, v]);
      await redis(['EXPIRE', key, 7776000]); // 90 dias
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') {
      const id = String(q.id || '');
      if (!OK.test(id)) return res.status(400).json({ erro: 'Id inválido' });
      await redis(['HDEL', key, id]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ erro: 'Método não permitido' });
  } catch (e) {
    return res.status(500).json({ erro: String(e.message || e) });
  }
};

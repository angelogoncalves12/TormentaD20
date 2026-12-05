# Ficha Tormenta20 — Códice do Aço

Ficha automatizada de **Tormenta20 (Jogo do Ano)** para jogar online com o grupo, com regras da casa do **Códice do Aço**, mesas com senha e rolagem de dados compartilhada com o Mestre.

> ## ⚠️ Projeto feito por diversão
>
> Este é um **projeto de hobby**, criado de brincadeira para a minha mesa, no estilo **vibe coding**: o código foi escrito com ajuda de uma IA (Claude, da Anthropic) a partir de conversas e ideias, e **depois revisado por mim**.
>
> Isso significa que:
> - ele **não é um produto profissional** e não tem garantia nenhuma;
> - pode ter bugs, regras mal interpretadas e arestas na interface;
> - a revisão de código foi feita por quem joga, não por uma equipe de segurança;
> - **não é um projeto oficial**: não tem ligação com a Jambô Editora nem com os autores de Tormenta20.
>
> Se achar um erro, abra uma issue ou mande um pull request. Toda ajuda é bem-vinda.

## O que ele faz

**Ficha**
- Atributos, classes (14) com multiclasse, PV, PM e SAN calculados sozinhos.
- 29 perícias com bônus automático (½ nível, atributo, treinamento e penalidade de armadura).
- Raças com modificadores e habilidades prontas, que viram poderes com efeitos automáticos.
- Habilidades, poderes e magias cadastráveis. Cada poder pode alterar atributos, PV, PM, CA, deslocamento, perícias etc.
- Armas, armaduras e escudos, carga e sobrecarga, e catálogo de itens da Tabela 3-6.
- Foto/token e vários personagens no mesmo navegador (útil para o Mestre guardar NPCs).

**Regras da mesa (Códice do Aço)**
- Vantagem, vantagem extrema, desvantagem e desvantagem extrema.
- Reações defensivas: Bloquear, Esquivar e Contra-atacar.
- Morrendo, socorro com Cura, Sanidade e itens de cura.
- CD de magia = 10 + círculo da magia + atributo-chave.
- Armaduras pesadas limitam o deslocamento a 6 m, montaria vai a 15 m.

**Mesas online**
- Criar mesa com nome e senha, e entrar informando os dois. Dá para participar de **várias mesas**, cada uma com suas fichas.
- O **Mestre** (quem criou) vê todas as fichas e todas as rolagens e pode **abrir e editar a ficha de um jogador em tempo real**. As alterações aparecem na tela do jogador em até cerca de 20 segundos.
- Cada **jogador** vê só a própria ficha e as próprias rolagens, e pode ter 1 ficha por mesa.
- **NPCs e inimigos** criados pelo Mestre nunca aparecem para os jogadores: o servidor só entrega a cada jogador as fichas dele.
- Uma ficha só vai para a mesa se você **aceitar**: o app pergunta "Adicionar esta ficha à mesa?" e dá para dizer não (a ficha fica só no seu aparelho).
- **Biblioteca de personagens:** fichas guardadas no aparelho, agrupadas por mesa, com abrir, duplicar, excluir e adicionar ou tirar da mesa.
- Dados d4, d6, d8, d20 e d100.

## Como usar

**Jogadores e Mestres: é só abrir o link, sem instalar nem hospedar nada.**

👉 **https://tormentad20.vercel.app/**

- Abra o link no celular ou no computador e crie ou abra seu personagem.
- Para jogar em grupo, vá na aba **Mesa**: o Mestre cria a mesa com nome e senha, e os jogadores entram com os mesmos dados.
- A ficha fica salva no seu navegador. Dá para baixar uma cópia (.html ou .json) para guardar ou levar a outro aparelho.

## Como funciona

```
index.html      Ficha completa (HTML, CSS e JS em um único arquivo, funciona offline)
api/mesa.js     API das mesas (função serverless da Vercel)
package.json    Metadados mínimos do projeto
```

- A ficha é salva automaticamente no navegador (`localStorage`) e pode ser baixada como `.html` ou `.json`.
- As mesas usam a API em `api/mesa.js`, que guarda os dados num **Redis (Upstash)**.
- Sem a API (por exemplo, abrindo o arquivo direto no computador), a ficha funciona normalmente, só a aba **Mesa** fica indisponível.
- O JavaScript foi convertido para ES5 para rodar em navegadores mais antigos. Não há dependências nem etapa de build para quem for só publicar.

## Quer a sua própria cópia? (fork e hospedagem)

**Isso é totalmente opcional.** Quem só quer jogar usa o link acima.

Você é livre para fazer **fork** do repositório e hospedar onde preferir (Vercel, outro serviço, servidor próprio). As mesas online dependem da API em `api/mesa.js` e de um banco Redis. Sem elas, a ficha continua funcionando normalmente, só a aba **Mesa** fica indisponível.

Passo a passo para publicar na **Vercel**:

1. Faça o fork, ou coloque os arquivos na raiz de um repositório seu, e conecte o repositório à Vercel.
2. No projeto da Vercel, vá em **Storage** (ou **Marketplace**) e conecte um banco **Upstash Redis** (há plano gratuito). As variáveis de ambiente são criadas sozinhas. A API aceita `KV_REST_API_URL` e `KV_REST_API_TOKEN`, ou `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`.
3. Opcional: crie a variável `SALA_SECRET` com um texto longo e aleatório. Sem ela, o servidor usa o token do banco como chave.
4. Faça um novo deploy (**Redeploy**) para as variáveis passarem a valer.
5. Abra o seu link, vá na aba **Mesa** e crie uma mesa para testar.

Mesas e fichas de cada hospedagem são separadas: quem usa a sua cópia não enxerga as mesas do link oficial, e vice-versa.

## Segurança e privacidade

- As senhas das mesas são guardadas com hash (scrypt) e há limite de 10 tentativas por minuto por IP.
- Depois de entrar, a ficha usa um token em vez da senha. Quem não é o Mestre só recebe do servidor as próprias fichas e rolagens.
- A **chave do mestre**, mostrada na criação da mesa, permite recuperar o papel de Mestre em outro aparelho. Guarde-a.
- As fichas das mesas ficam no banco por 90 dias desde a última gravação.
- É um projeto de hobby: **não coloque nada sensível** nas fichas e nas notas.

## Limitações conhecidas

- Não inclui a lista completa de poderes de classe e magias do livro. Você cadastra os que o personagem tiver.
- A divisão das armas entre simples, marciais e exóticas segue a ordem da tabela do livro, que é uma dedução.
- O teste de Sanidade rola Vontade, porque o guia da mesa não define a perícia.
- Se o Mestre e o jogador editarem a mesma ficha ao mesmo tempo, vale quem gravar por último. A sincronização consulta o servidor a cada 20 segundos (consome comandos do plano gratuito do Upstash).
- Foi testado num navegador de teste e com um banco simulado, mas pouco em uso real.

## Créditos e aviso legal

- **Tormenta20** e seu universo pertencem à **Jambô Editora** e aos seus autores. Este projeto é uma obra de fã, sem fins lucrativos.
- O repositório contém apenas resumos curtos de regras para fins de automação. Para jogar de verdade, compre o livro.
- As regras da casa são do **Códice do Aço**, a mesa de quem criou o projeto.
- Código feito com ajuda do **Claude (Anthropic)** e revisado pelo autor.

## Licença

Defina aqui a licença que preferir (por exemplo MIT) antes de tornar o repositório público. Enquanto isso não for definido, deixe combinado no texto que o fork e a rehospedagem são liberados.

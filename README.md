# MARCO

Portal de notícias e discussões baseado em fork, mantido por Jonathas Oliveira.

## Rodar localmente

Pré-requisitos:

- Node.js 20 (LTS)
- Docker Engine com Docker Compose

Instalação:

```bash
npm install
cp .env.example .env
```

Configure `DATABASE_URL` (Neon) no `.env` para rodar `npm run dev` / `npm run next`.

Para desenvolvimento:

```bash
npm run dev
```

Para testes locais, suba os serviços Docker e rode os testes (o wrapper já isola o banco local):

```bash
npm run services:up
npm test
```

## Scripts

- `npm run dev` — sobe o Next.js com Neon.
- `npm test` — roda a suíte (Vitest) com banco local + mailcatcher.
- `npm run build` — build de produção.

## Variáveis

Veja `.env.example` para a lista de variáveis de ambiente.

## Licença

MIT. Veja [LICENSE](LICENSE).

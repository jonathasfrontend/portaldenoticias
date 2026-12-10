import { config as loadEnv } from 'dotenv';
import { register } from 'node:module';

// `--import` executa este módulo antes do entrypoint do worker: o env precisa
// existir antes de qualquer import de `models/`/`infra/` (o pool de conexões
// de `infra/database.js` é configurado no import, e imports ESM são hoisted —
// código no `worker.js` rodaria tarde demais). Mesma precedência do Next.js:
// produção → local → padrão; dotenv não sobrescreve variável já definida.
loadEnv({ path: '.env.production.local' });
loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

register('./worker-loader.mjs', import.meta.url);

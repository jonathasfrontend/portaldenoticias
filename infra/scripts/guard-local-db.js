// Barreira de segurança operacional (SEC-006 da auditoria): scripts de
// migração e seed só podem atingir bancos locais. O `.env` do projeto aponta
// para o banco de produção (Neon), e um `migration:run`/`seed` descuidado já
// chegou a aplicar mudanças lá. Para sobrescrever conscientemente, rode com
// `ALLOW_REMOTE_DATABASE=true`.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres', 'db']);

function getDatabaseHost(connectionString) {
  try {
    return new URL(connectionString).hostname;
  } catch {
    return null;
  }
}

function assertLocalDatabase() {
  const allowRemote = process.env.ALLOW_REMOTE_DATABASE === 'true';

  if (allowRemote) {
    console.warn('> AVISO: ALLOW_REMOTE_DATABASE=true — operação liberada para banco remoto.');
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.error('\n> ABORTADO: DATABASE_URL não está definida neste ambiente.');
    console.error('> Defina a variável (apontando para o banco local) antes de rodar migrações ou seed.\n');
    process.exit(1);
  }

  const host = getDatabaseHost(databaseUrl);

  if (host && LOCAL_HOSTS.has(host)) {
    return;
  }

  console.error(`\n> ABORTADO: DATABASE_URL aponta para "${host ?? 'host indeterminado'}", que não é um banco local.`);
  console.error('> Destinos aceitos sem sobrescrita: localhost, 127.0.0.1, ::1, "postgres" (compose) e "db".');
  console.error('> Se a operação em banco remoto for intencional, rode com ALLOW_REMOTE_DATABASE=true.\n');
  process.exit(1);
}

assertLocalDatabase();

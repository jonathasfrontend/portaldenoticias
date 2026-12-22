import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

const pages = [
  { path: '/sobre', title: 'Sobre' },
  { path: '/etica', title: 'Ética' },
  { path: '/politica-de-correcoes', title: 'Política de Correções' },
  { path: '/privacidade', title: 'Privacidade' },
  { path: '/expediente', title: 'Expediente' },
  { path: '/faq', title: 'FAQ' },
  { path: '/termos-de-uso', title: 'Termos de Uso' },
];

describe.each(pages)('Página institucional: $path', ({ path, title }) => {
  it('responde 200 e renderiza o título', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}${path}`);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain(title);
  });
});

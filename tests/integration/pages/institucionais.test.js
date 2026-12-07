import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('Páginas institucionais', () => {
  const routes = [
    '/sobre',
    '/etica',
    '/politica-de-correcoes',
    '/privacidade',
    '/expediente',
    '/contato',
    '/faq',
    '/termos-de-uso',
  ];

  test.each(routes)('%s responde 200 e linka no rodapé', async (route) => {
    const response = await fetch(`${orchestrator.webserverUrl}${route}`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('href="/sobre"');
    expect(html).toContain('href="/etica"');
    expect(html).toContain('href="/politica-de-correcoes"');
    expect(html).toContain('href="/privacidade"');
    expect(html).toContain('href="/expediente"');
  });
});

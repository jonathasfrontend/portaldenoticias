import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('páginas editoriais com slug malformado ou inexistente', () => {
  test('/editoria com slug malformado responde 404 em vez de 500', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/editoria/foo_bar`);

    expect(response.status).toBe(404);
  });

  test('/editoria com slug inexistente responde 404', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/editoria/nao-existe`);

    expect(response.status).toBe(404);
  });

  test('/tag com slug malformado responde 404 em vez de 500', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/tag/Foo`);

    expect(response.status).toBe(404);
  });

  test('/tag com slug inexistente responde 404', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/tag/nao-existe`);

    expect(response.status).toBe(404);
  });
});

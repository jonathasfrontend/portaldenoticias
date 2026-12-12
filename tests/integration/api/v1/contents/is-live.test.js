import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('is_live (cobertura ao vivo)', () => {
  test('ativa is_live em news publicada', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser({ with: ['create:content:news', 'update:content'] });

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Cobertura ao vivo da apuração',
      body: 'Acompanhe em tempo real.',
      type: 'news',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      is_live: true,
    });

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual(expect.objectContaining({ is_live: true }));
  });

  test('rejeita is_live em conteúdo comum', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser({ with: ['create:content', 'update:content'] });

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Conteúdo comum',
      body: 'Não é notícia da redação.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      is_live: true,
    });

    expect(response.status).toBe(422);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'ValidationError',
        key: 'is_live',
      }),
    );
  });
});

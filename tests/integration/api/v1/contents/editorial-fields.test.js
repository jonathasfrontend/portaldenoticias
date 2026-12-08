import RequestBuilder from 'tests/request-builder';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('Campos editoriais do conteúdo', () => {
  test('cria conteúdo com type "news"', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    await requestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const { response, responseBody } = await requestBuilder.post({
      title: 'Notícia publicada pelo portal',
      body: 'Corpo da notícia com informações factuais.',
      status: 'published',
      type: 'news',
    });

    expect(response.status).toBe(201);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        title: 'Notícia publicada pelo portal',
        type: 'news',
        status: 'published',
      }),
    );
  });

  test('aceita kind editorial e rejeita valor fora do CHECK', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Conteúdo com kind',
      body: 'Corpo do conteúdo com kind.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      kind: 'analysis',
    });

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual(expect.objectContaining({ kind: 'analysis' }));

    const invalid = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      kind: 'invalido',
    });

    expect(invalid.response.status).toBe(400);
    expect(invalid.responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'ValidationError',
        key: 'kind',
      }),
    );
  });
});

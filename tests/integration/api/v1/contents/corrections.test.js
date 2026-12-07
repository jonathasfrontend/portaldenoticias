import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('Correções da matéria', () => {
  test('autor registra correções, GET lista em ordem cronológica e updated_at não muda', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com correções',
      body: 'Corpo da matéria que será corrigida.',
      status: 'published',
    });

    const before = await requestBuilder.get(`/${user.username}/${contentObject.slug}`);

    const first = await requestBuilder.post(`/${user.username}/${contentObject.slug}/corrections`, {
      text: 'Corrigimos o nome da instituição citada.',
    });
    const second = await requestBuilder.post(`/${user.username}/${contentObject.slug}/corrections`, {
      text: 'Corrigimos a data do evento.',
    });

    expect(first.response.status).toBe(201);
    expect(first.responseBody).toStrictEqual(
      expect.objectContaining({
        text: 'Corrigimos o nome da instituição citada.',
      }),
    );
    expect(second.response.status).toBe(201);

    const list = await requestBuilder.get(`/${user.username}/${contentObject.slug}/corrections`);

    expect(list.response.status).toBe(200);
    expect(list.responseBody.map((row) => row.text)).toStrictEqual([
      'Corrigimos o nome da instituição citada.',
      'Corrigimos a data do evento.',
    ]);

    const after = await requestBuilder.get(`/${user.username}/${contentObject.slug}`);

    expect(after.responseBody.updated_at).toBe(before.responseBody.updated_at);
  });

  test('anônimo e outro usuário não podem registrar correção', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria protegida',
      body: 'Corpo da matéria protegida.',
      status: 'published',
    });

    const anonymousBuilder = new RequestBuilder('/api/v1/contents');
    const anonymousResponse = await anonymousBuilder.post(`/${author.username}/${contentObject.slug}/corrections`, {
      text: 'Tentativa anônima.',
    });

    expect(anonymousResponse.response.status).toBe(403);

    const otherBuilder = new RequestBuilder('/api/v1/contents');
    await otherBuilder.buildUser();
    const otherResponse = await otherBuilder.post(`/${author.username}/${contentObject.slug}/corrections`, {
      text: 'Tentativa de outro usuário.',
    });

    expect(otherResponse.response.status).toBe(403);
  });

  test('editor com "update:content:others" registra correção e página renderiza o bloco', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria corrigida por editor',
      body: 'Corpo da matéria corrigida por editor.',
      status: 'published',
    });

    const editorBuilder = new RequestBuilder('/api/v1/contents');
    await editorBuilder.buildUser({ with: ['update:content:others'] });

    const { response } = await editorBuilder.post(`/${author.username}/${contentObject.slug}/corrections`, {
      text: 'Editor corrigiu o trecho sobre o orçamento.',
    });

    expect(response.status).toBe(201);

    const pageResponse = await fetch(`${orchestrator.webserverUrl}/${author.username}/${contentObject.slug}`);
    const html = await pageResponse.text();

    expect(pageResponse.status).toBe(200);
    expect(html).toContain('Correções');
    expect(html).toContain('Editor corrigiu o trecho sobre o orçamento.');
  });
});

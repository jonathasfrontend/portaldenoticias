import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('POST live (cobertura ao vivo)', () => {
  test('repórter dono da própria news publicada posta entrada', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser({ with: ['create:content:news'] });

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Apuração ao vivo do resultado',
      body: 'Cobertura em tempo real.',
      type: 'news',
      status: 'published',
    });

    const { response, responseBody } = await authorBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Primeiro parcial divulgado.',
    });

    expect(response.status).toBe(201);
    expect(responseBody).toStrictEqual(expect.objectContaining({ body: 'Primeiro parcial divulgado.' }));
  });

  test('editor com review:content posta em news de terceiro', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Plantão editorial ao vivo',
      body: 'Cobertura da redação.',
      type: 'news',
      status: 'published',
    });

    const editorBuilder = new RequestBuilder('/api/v1/contents');
    await editorBuilder.buildUser({ with: ['review:content'] });

    const { response } = await editorBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Atualização do editor.',
    });

    expect(response.status).toBe(201);
  });

  test('dono de conteúdo comum (não-news) é barrado', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Publicação comum do usuário',
      body: 'Não é notícia.',
      status: 'published',
    });

    const { response } = await authorBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Tentativa em conteúdo comum.',
    });

    expect(response.status).toBe(403);
  });

  test('editor é barrado em news rascunho', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria em construção',
      body: 'Rascunho da matéria.',
      type: 'news',
      status: 'draft',
    });

    const editorBuilder = new RequestBuilder('/api/v1/contents');
    await editorBuilder.buildUser({ with: ['review:content'] });

    const { response } = await editorBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Tentativa em rascunho.',
    });

    expect(response.status).toBe(403);
  });

  test('editor é barrado em conteúdo comum de terceiro', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Conteúdo comum de terceiro',
      body: 'Não é notícia.',
      status: 'published',
    });

    const editorBuilder = new RequestBuilder('/api/v1/contents');
    await editorBuilder.buildUser({ with: ['review:content'] });

    const { response } = await editorBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Tentativa em matéria de terceiro.',
    });

    expect(response.status).toBe(403);
  });

  test('anônimo é barrado', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Cobertura aberta',
      body: 'Corpo da cobertura.',
      type: 'news',
      status: 'published',
    });

    const anonymousBuilder = new RequestBuilder('/api/v1/contents');
    const { response } = await anonymousBuilder.post(`/${author.username}/${contentObject.slug}/live`, {
      body: 'Tentativa anônima.',
    });

    expect(response.status).toBe(403);
  });
});

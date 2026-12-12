import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('GET/PUT /api/v1/contents/[username]/[slug]/tags', () => {
  test('GET público começa vazio', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria sem tags',
      body: 'Corpo.',
      status: 'published',
    });

    const publicBuilder = new RequestBuilder('/api/v1/contents');
    const { response, responseBody } = await publicBuilder.get(`/${author.username}/${contentObject.slug}/tags`);

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual([]);
  });

  test('repórter dono vincula tags novas e existentes', async () => {
    const adminBuilder = new RequestBuilder('/api/v1/tags');
    await adminBuilder.buildUser({ with: ['manage:sections'] });
    await adminBuilder.post({ name: 'Economia' });

    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser({ with: ['create:content:news'] });
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria com tags',
      body: 'Corpo.',
      status: 'published',
    });

    const { response, responseBody } = await authorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['Economia', 'Juros', ' Mercado   Imobiliário ', 'Economia'],
    });

    expect(response.status).toBe(200);
    expect(responseBody.map((tag) => tag.slug)).toStrictEqual(['economia', 'juros', 'mercado-imobiliario']);

    const readBack = await authorBuilder.get(`/${author.username}/${contentObject.slug}/tags`);
    expect(readBack.responseBody).toHaveLength(3);
  });

  test('GET serve prefill para rascunho em edição', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser({ with: ['create:content:news'] });
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Rascunho com tags',
      body: 'Corpo.',
      type: 'news',
      status: 'draft',
    });

    await authorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, { tags: ['Rascunho Tag'] });

    const { response, responseBody } = await authorBuilder.get(`/${author.username}/${contentObject.slug}/tags`);

    expect(response.status).toBe(200);
    expect(responseBody.map((tag) => tag.slug)).toStrictEqual(['rascunho-tag']);
  });

  test('segundo PUT substitui o conjunto (remove o que saiu)', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser({ with: ['create:content:news'] });
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria de tags mutáveis',
      body: 'Corpo.',
      status: 'published',
    });

    await authorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['Imposto', 'Renda'],
    });
    const { responseBody } = await authorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['Imposto'],
    });

    expect(responseBody.map((tag) => tag.slug)).toStrictEqual(['imposto']);
  });

  test('editor com review:content substitui tags de matéria de terceiro', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria editada por editor',
      body: 'Corpo.',
      status: 'published',
    });

    const editorBuilder = new RequestBuilder('/api/v1/contents');
    await editorBuilder.buildUser({ with: ['review:content'] });

    const { response } = await editorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['Edição do Editor'],
    });

    expect(response.status).toBe(200);
  });

  test('usuário comum sem relação recebe 403', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria protegida de tags',
      body: 'Corpo.',
      status: 'published',
    });

    const otherBuilder = new RequestBuilder('/api/v1/contents');
    await otherBuilder.buildUser();

    const { response } = await otherBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['Tentativa'],
    });

    expect(response.status).toBe(403);
  });

  test('conteúdo filho recebe 400', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser();
    const rootContent = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Raiz com comentário',
      body: 'Corpo.',
      status: 'published',
    });
    const childContent = await orchestrator.createContent({
      parent_id: rootContent.id,
      owner_id: author.id,
      body: 'Comentário.',
    });

    const { response } = await authorBuilder.put(`/${author.username}/${childContent.slug}/tags`, {
      tags: ['Filho'],
    });

    expect(response.status).toBe(400);
  });

  test('mais de 10 tags recebe 422', async () => {
    const authorBuilder = new RequestBuilder('/api/v1/contents');
    const author = await authorBuilder.buildUser({ with: ['create:content:news'] });
    const contentObject = await orchestrator.createContent({
      owner_id: author.id,
      title: 'Matéria com tags demais',
      body: 'Corpo.',
      status: 'published',
    });

    const { response } = await authorBuilder.put(`/${author.username}/${contentObject.slug}/tags`, {
      tags: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11'],
    });

    expect(response.status).toBe(422);
  });
});

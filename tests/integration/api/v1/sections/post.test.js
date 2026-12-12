import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('POST /api/v1/sections', () => {
  test('usuário sem manage:sections recebe 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser();

    const { response } = await requestBuilder.post({ name: 'Economia' });

    expect(response.status).toBe(403);
  });

  test('usuário anônimo recebe 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');

    const { response } = await requestBuilder.post({ name: 'Economia' });

    expect(response.status).toBe(403);
  });

  test('cria editoria com slug gerado do nome', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const { response, responseBody } = await requestBuilder.post({ name: 'Economia Global' });

    expect(response.status).toBe(201);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'Economia Global',
        slug: 'economia-global',
      }),
    );
  });

  test('cria editoria com slug explícito, posição e pai', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const parent = await requestBuilder.post({ name: 'Esportes' });
    const parentId = (await requestBuilder.get()).responseBody.find((section) => section.slug === 'esportes').id;

    const { response, responseBody } = await requestBuilder.post({
      slug: 'futebol',
      name: 'Futebol',
      position: 5,
      parent_id: parentId,
    });

    expect(response.status).toBe(201);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        slug: 'futebol',
        name: 'Futebol',
        position: 5,
        parent_id: parentId,
      }),
    );
    expect(parent.response.status).toBe(201);
  });

  test('slug duplicado recebe 422', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    await requestBuilder.post({ name: 'Tecnologia' });
    const { response, responseBody } = await requestBuilder.post({ slug: 'tecnologia', name: 'Outra' });

    expect(response.status).toBe(422);
    expect(responseBody).toStrictEqual(expect.objectContaining({ name: 'UnprocessableEntityError' }));
    expect(responseBody.message).toMatch(/tecnologia/);
  });

  test('nome ausente recebe 400', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const { response } = await requestBuilder.post({ slug: 'sem-nome' });

    expect(response.status).toBe(400);
  });

  test('pai inexistente recebe 422', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const { response } = await requestBuilder.post({
      name: 'Filha Órfã',
      parent_id: '00000000-0000-4000-8000-000000000000',
    });

    expect(response.status).toBe(422);
  });
});

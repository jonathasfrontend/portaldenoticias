import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

async function createSection(requestBuilder, body) {
  const { responseBody } = await requestBuilder.post(body);
  return responseBody;
}

describe('PATCH /api/v1/sections/[id]', () => {
  test('usuário sem manage:sections recebe 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });
    const section = await createSection(requestBuilder, { name: 'Meio Ambiente' });

    const otherBuilder = new RequestBuilder('/api/v1/sections');
    await otherBuilder.buildUser();

    const { response } = await otherBuilder.patch(`/${section.id}`, { name: 'Outro nome' });

    expect(response.status).toBe(403);
  });

  test('renomeia e reordena editoria', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });
    const section = await createSection(requestBuilder, { name: 'Política' });

    const { response, responseBody } = await requestBuilder.patch(`/${section.id}`, {
      name: 'Política Nacional',
      position: 3,
    });

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        id: section.id,
        name: 'Política Nacional',
        position: 3,
      }),
    );
  });

  test('PATCH só de nome preserva a posição atual', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });
    const section = await createSection(requestBuilder, { name: 'Educação', position: 7 });

    const { response, responseBody } = await requestBuilder.patch(`/${section.id}`, {
      name: 'Educação Básica',
    });

    expect(response.status).toBe(200);
    expect(responseBody.position).toBe(7);
    expect(responseBody.name).toBe('Educação Básica');
  });

  test('slug é imutável mesmo quando enviado no PATCH', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });
    const section = await createSection(requestBuilder, { name: 'Cultura' });

    const { response, responseBody } = await requestBuilder.patch(`/${section.id}`, {
      slug: 'cultura-novo',
      name: 'Cultura e Lazer',
    });

    expect(response.status).toBe(200);
    expect(responseBody.slug).toBe(section.slug);
    expect(responseBody.slug).toBe('cultura');
    expect(responseBody.name).toBe('Cultura e Lazer');
  });

  test('id inexistente recebe 404', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const { response } = await requestBuilder.patch('/00000000-0000-4000-8000-000000000000', { name: 'X' });

    expect(response.status).toBe(404);
  });

  test('pai inexistente recebe 422', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/sections');
    await requestBuilder.buildUser({ with: ['manage:sections'] });
    const section = await createSection(requestBuilder, { name: 'Ciência' });

    const { response } = await requestBuilder.patch(`/${section.id}`, {
      parent_id: '00000000-0000-4000-8000-000000000000',
    });

    expect(response.status).toBe(422);
  });
});

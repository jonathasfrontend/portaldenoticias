import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('GET /api/v1/tags', () => {
  test('lista pública começa vazia e reflete criações', async () => {
    const publicBuilder = new RequestBuilder('/api/v1/tags');

    const empty = await publicBuilder.get();
    expect(empty.response.status).toBe(200);
    expect(empty.responseBody).toStrictEqual([]);

    const adminBuilder = new RequestBuilder('/api/v1/tags');
    await adminBuilder.buildUser({ with: ['manage:sections'] });
    const created = await adminBuilder.post({ name: 'Economia' });
    expect(created.response.status).toBe(201);

    const after = await publicBuilder.get();
    expect(after.response.status).toBe(200);
    expect(after.responseBody).toStrictEqual([expect.objectContaining({ slug: 'economia', name: 'Economia' })]);
  });
});

describe('POST /api/v1/tags', () => {
  test('usuário sem manage:sections recebe 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/tags');
    await requestBuilder.buildUser();

    const { response } = await requestBuilder.post({ name: 'Inflação' });

    expect(response.status).toBe(403);
  });

  test('cria tag com slug gerado do nome', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/tags');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    const { response, responseBody } = await requestBuilder.post({ name: 'Mercado Imobiliário' });

    expect(response.status).toBe(201);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({ name: 'Mercado Imobiliário', slug: 'mercado-imobiliario' }),
    );
  });

  test('tag duplicada recebe 422', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/tags');
    await requestBuilder.buildUser({ with: ['manage:sections'] });

    await requestBuilder.post({ name: 'Energia' });
    const { response, responseBody } = await requestBuilder.post({ name: 'Energia' });

    expect(response.status).toBe(422);
    expect(responseBody).toStrictEqual(expect.objectContaining({ name: 'UnprocessableEntityError' }));
    expect(responseBody.message).toMatch(/energia/);
  });
});

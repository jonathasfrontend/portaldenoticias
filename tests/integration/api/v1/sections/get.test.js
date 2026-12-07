import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';
import section from 'models/section.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('GET /api/v1/sections', () => {
  test('lista editorias ordenadas por position', async () => {
    await section.create({ slug: 'tecnologia', name: 'Tecnologia', position: 20 });
    await section.create({ slug: 'economia', name: 'Economia', position: 10 });

    const requestBuilder = new RequestBuilder('/api/v1/sections');
    const { response, responseBody } = await requestBuilder.get();

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual([
      expect.objectContaining({ slug: 'economia', name: 'Economia', position: 10 }),
      expect.objectContaining({ slug: 'tecnologia', name: 'Tecnologia', position: 20 }),
    ]);
  });
});

import database from 'infra/database.js';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('POST /api/v1/push/send', () => {
  test('sem permissão → 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser();

    const { response } = await requestBuilder.post({ title: 't', body: 'b' });

    expect(response.status).toBe(403);
  });

  test('com publish:content → 202 { queued, job_id } e job gravado na fila', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser({ with: ['publish:content'] });

    const { response, responseBody } = await requestBuilder.post({ title: 't', body: 'b', push_url: '/x' });

    expect(response.status).toBe(202);
    expect(responseBody.queued).toBe(true);
    expect(responseBody.job_id).toBeTruthy();

    const stored = await database.query({
      text: 'SELECT name, state FROM pgboss.job WHERE id = $1;',
      values: [responseBody.job_id],
    });

    expect(stored.rows[0]).toMatchObject({ name: 'push-broadcast', state: 'created' });
  });

  test('corpo inválido → 400', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser({ with: ['publish:content'] });

    const { response } = await requestBuilder.post({ body: 'sem título' });

    expect(response.status).toBe(400);
  });
});

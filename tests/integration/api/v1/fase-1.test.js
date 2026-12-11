import { version as uuidVersion } from 'uuid';

import database from 'infra/database.js';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

// Notícias da redação seguem o fluxo rascunho → revisão → publicado
// (validateStatusTransition exige essa sequência para quem é editorial).
async function publishNews(contentsRequestBuilder, payload) {
  const { responseBody: draft } = await contentsRequestBuilder.post({ ...payload, status: 'draft' });

  await contentsRequestBuilder.patch(`/${draft.owner_username}/${draft.slug}`, {
    status: 'in_review',
  });

  return await contentsRequestBuilder.patch(`/${draft.owner_username}/${draft.slug}`, {
    status: 'published',
  });
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('Fase 1 — Operação de redação', () => {
  describe('Item 3 — Home builder (slots de capa)', () => {
    test('GET /api/v1/home-slots retorna slots publicados e não expirados', async () => {
      const homeSlotsRequestBuilder = new RequestBuilder('/api/v1/home-slots');

      const { response, responseBody } = await homeSlotsRequestBuilder.get();

      expect.soft(response.status).toBe(200);
      expect(Array.isArray(responseBody)).toBe(true);
    });

    test('PUT /api/v1/home-slots requer publish:content', async () => {
      const homeSlotsRequestBuilder = new RequestBuilder('/api/v1/home-slots');
      await homeSlotsRequestBuilder.buildUser();

      const { response, responseBody } = await homeSlotsRequestBuilder.put({
        slot_key: 'hero',
        content_id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      });

      expect.soft(response.status).toBe(403);
      expect(responseBody.name).toBe('ForbiddenError');
    });
  });

  describe('Item 4 — Plantão (breaking)', () => {
    test('Conteúdo is_breaking=true é exposto via /api/v1/home-slots?is_breaking', async () => {
      const contentsRequestBuilder = new RequestBuilder('/api/v1/contents');
      await contentsRequestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

      const { response: publishResponse, responseBody: breakingContent } = await publishNews(contentsRequestBuilder, {
        title: 'Notícia de plantão',
        body: 'Corpo da notícia de plantão.',
        type: 'news',
        is_breaking: true,
      });

      expect.soft(publishResponse.status).toBe(200);
      expect(breakingContent.status).toBe('published');
      expect(breakingContent.is_breaking).toBe(true);

      const homeSlotsRequestBuilder = new RequestBuilder('/api/v1/home-slots?is_breaking=true');
      const { response, responseBody } = await homeSlotsRequestBuilder.get();

      expect.soft(response.status).toBe(200);
      expect(Array.isArray(responseBody)).toBe(true);
    });
  });

  describe('Item 6 — Newsletter (opt-in / opt-out)', () => {
    // Double opt-in: o token sai por email e nunca no corpo da resposta.
    // O teste lê o token direto do banco para exercitar confirm/unsubscribe.
    async function getTokenByEmail(email) {
      const results = await database.query({
        text: 'SELECT confirmation_token FROM subscriptions WHERE email = $1;',
        values: [email],
      });
      return results.rows[0]?.confirmation_token;
    }

    test('POST /api/v1/subscriptions cria inscrição e envia token de confirmação', async () => {
      const subscriptionsRequestBuilder = new RequestBuilder('/api/v1/subscriptions');

      const { response, responseBody } = await subscriptionsRequestBuilder.post({
        email: 'fase1-teste@tabnews.com.br',
        frequency: 'daily',
      });

      expect.soft(response.status).toBe(201);
      expect(responseBody.email).toBe('fase1-teste@tabnews.com.br');
      expect(responseBody).not.toHaveProperty('confirmation_token');
      expect(uuidVersion(await getTokenByEmail('fase1-teste@tabnews.com.br'))).toBe(4);
    });

    test('PATCH /api/v1/subscriptions confirma inscrição por token', async () => {
      const subscriptionsRequestBuilder = new RequestBuilder('/api/v1/subscriptions');

      await subscriptionsRequestBuilder.post({
        email: 'fase1-confirm@tabnews.com.br',
        frequency: 'daily',
      });

      const confirmRequestBuilder = new RequestBuilder('/api/v1/subscriptions');
      const { response, responseBody } = await confirmRequestBuilder.patch({
        token: await getTokenByEmail('fase1-confirm@tabnews.com.br'),
      });

      expect.soft(response.status).toBe(200);
      expect(responseBody.confirmed_at).toBeDefined();
    });

    test('DELETE /api/v1/subscriptions descasdatra por token', async () => {
      const subscriptionsRequestBuilder = new RequestBuilder('/api/v1/subscriptions');

      await subscriptionsRequestBuilder.post({
        email: 'fase1-unsub@tabnews.com.br',
        frequency: 'daily',
      });

      const token = await getTokenByEmail('fase1-unsub@tabnews.com.br');
      const unsubscribeRequestBuilder = new RequestBuilder('/api/v1/subscriptions');
      const { response, responseBody } = await unsubscribeRequestBuilder.delete(`?token=${token}`);

      expect.soft(response.status).toBe(200);
      expect(responseBody.unsubscribed_at).toBeDefined();
    });
  });

  describe('Item 7 — Web push', () => {
    test('POST /api/v1/push/subscriptions registra subscription do usuário autenticado', async () => {
      const pushRequestBuilder = new RequestBuilder('/api/v1/push/subscriptions');
      await pushRequestBuilder.buildUser();

      const { response, responseBody } = await pushRequestBuilder.post({
        endpoint: 'https://fcm.googleapis.com/fcm/send/fase1-teste-endpoint',
        p256dh: 'fase1-teste-p256dh',
        push_auth: 'fase1-teste-auth',
      });

      expect.soft(response.status).toBe(201);
      expect(responseBody.endpoint).toContain('fase1-teste-endpoint');
      expect(uuidVersion(responseBody.id)).toBe(4);
    });
  });

  describe('Item 8 — Busca própria', () => {
    test('GET /api/v1/search devolve resultado local (não Google CSE)', async () => {
      const contentsRequestBuilder = new RequestBuilder('/api/v1/contents');
      await contentsRequestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

      const { response: publishResponse } = await publishNews(contentsRequestBuilder, {
        title: 'Fase 1 busca local juros economia',
        body: 'Conteúdo para teste de busca local da Fase 1.',
        type: 'news',
      });
      expect.soft(publishResponse.status).toBe(200);

      const searchRequestBuilder = new RequestBuilder('/api/v1/search?q=juros');
      const { response, responseBody } = await searchRequestBuilder.get();

      expect.soft(response.status).toBe(200);
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody.some((content) => content.title.includes('juros'))).toBe(true);
    });
  });

  describe('Item 7 — Job publish-scheduled', () => {
    test('POST /api/v1/jobs/publish-scheduled publica conteúdos agendados vencidos', async () => {
      const jobsRequestBuilder = new RequestBuilder('/api/v1/jobs/publish-scheduled');

      // P0.5 (SEC-004): em produção a rota é fail-closed e exige o header
      // quando `CRON_SECRET` está configurado no ambiente compartilhado.
      const cronSecret = process.env.CRON_SECRET;
      jobsRequestBuilder.buildHeaders(cronSecret ? { 'x-cron-secret': cronSecret } : {});

      const { response, responseBody } = await jobsRequestBuilder.post();

      expect.soft(response.status).toBe(200);
      expect(responseBody.published).toBeDefined();
    });
  });

  describe('Item 2 — Workflow (transições de status)', () => {
    test('Repórter não consegue pular in_review (draft -> published rejeitado)', async () => {
      const contentsRequestBuilder = new RequestBuilder('/api/v1/contents');
      await contentsRequestBuilder.buildUser({ with: ['create:content:news'] });

      const { responseBody: draft } = await contentsRequestBuilder.post({
        title: 'Rascunho para revisão',
        body: 'Corpo do rascunho.',
        type: 'news',
        status: 'draft',
      });

      const { response } = await contentsRequestBuilder.patch(`/${draft.owner_username}/${draft.slug}`, {
        status: 'published',
      });

      expect.soft(response.status).toBe(422);
    });
  });

  describe('Global — notícia da redação não entra em "Relevantes" por TabCoin', () => {
    test('type="news" não credita TabCoin inicial', async () => {
      const contentsRequestBuilder = new RequestBuilder('/api/v1/contents');
      await contentsRequestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

      const { response: publishResponse, responseBody: news } = await publishNews(contentsRequestBuilder, {
        title: 'Notícia da redação',
        body: 'Corpo da notícia.',
        type: 'news',
      });

      expect.soft(publishResponse.status).toBe(200);
      expect(news.type).toBe('news');
      expect(news.tabcoins).toBe(0);
    });
  });
});

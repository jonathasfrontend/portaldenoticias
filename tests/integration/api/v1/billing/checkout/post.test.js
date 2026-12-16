import database from 'infra/database.js';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('POST /api/v1/billing/checkout', () => {
  test('anônimo → 401', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'monthly' }),
    });

    expect(response.status).toBe(401);
  });

  // Ramos do provider `dev` exigem NODE_ENV !== 'production' efetivo no
  // bundle do servidor. O `next build` SEMPRE inline `NODE_ENV:'production'`
  // (next/dist/build/define-env.js), então com `next start` o guard
  // SEC-003 dispara mesmo com `NODE_ENV=test` exportado no processo. O fluxo
  // dev (201 + entitlement) é coberto pelos testes unitários (com mocks) e
  // fica acessível apenas rodando os testes com `next dev` (proibido nesta
  // máquina — Global Constraint do plano).
  // eslint-disable-next-line vitest/no-disabled-tests
  test.skip('dev: cria entitlement e segundo POST → 409 (guard)', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    await requestBuilder.buildUser();

    const first = await requestBuilder.post({ plan: 'monthly' });

    expect(first.response.status).toBe(201);
    expect(first.responseBody.provider).toBe('dev');
    expect(first.responseBody.entitlement).toBeTruthy();

    const second = await requestBuilder.post({ plan: 'annual' });

    expect(second.response.status).toBe(409);
    expect(second.responseBody.error_location_code).toBe('MODEL:BILLING:CREATE_CHECKOUT:ENTITLEMENT_ALREADY_ACTIVE');
  });

  test('stripe com entitlement ativa → 409 antes de chamar o gateway', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    const user = await requestBuilder.buildUser();

    // Entitlement ativa criada direto no banco (o grant real acontece no
    // webhook; o que interessa aqui é a ORDEM do guard). `provider: 'stripe'`
    // garante que, sem o guard, o fluxo seguiria para o checkout do gateway.
    await database.query({
      text: `
        INSERT INTO entitlements (user_id, plan, provider, provider_ref, expires_at)
        VALUES ($1, 'monthly', 'stripe', 'sub_ativa_teste', NOW() + INTERVAL '30 days')
        ;`,
      values: [user.id],
    });

    const { response, responseBody } = await requestBuilder.post({ plan: 'monthly', provider: 'stripe' });

    expect(response.status).toBe(409);
    expect(responseBody.error_location_code).toBe('MODEL:BILLING:CREATE_CHECKOUT:ENTITLEMENT_ALREADY_ACTIVE');
  });

  test('stripe sem chaves → 503 citando as variáveis e sem entitlement no banco', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    const entitlementRequest = new RequestBuilder('/api/v1/billing/entitlements');
    const user = await requestBuilder.buildUser();
    await entitlementRequest.setUser(user);

    const { response, responseBody } = await requestBuilder.post({ plan: 'monthly', provider: 'stripe' });

    expect(response.status).toBe(503);
    // `ServiceError` não é mapeado com a action original pelo controller
    // (vira InternalServerError com action genérica preservando o status e
    // o `error_location_code`); o texto da action com os nomes das variáveis
    // é coberto no teste unitário.
    expect(responseBody.error_location_code).toBe('MODEL:BILLING:CREATE_CHECKOUT:STRIPE_CONFIG_MISSING');

    // Nenhuma entitlement deve ter sido criada para este usuário.
    const entitlementResponse = await entitlementRequest.get();
    expect(entitlementResponse.response.status).toBe(200);
    expect(entitlementResponse.responseBody.entitlement).toBeNull();
    expect(entitlementResponse.responseBody.has_active_entitlement).toBe(false);
  });

  test('provider inválido → rejeitado antes do billing (400 na rota)', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    await requestBuilder.buildUser();

    const { response, responseBody } = await requestBuilder.post({ plan: 'monthly', provider: 'pix' });

    // A validação Joi da rota rejeita antes do billing (defesa em
    // profundidade); `ValidationError` tem default 400. O 422
    // `PROVIDER_NOT_SUPPORTED` do model é coberto no teste unitário.
    expect(response.status).toBe(400);
    expect(responseBody.error_location_code).toBe('MODEL:VALIDATOR:FINAL_SCHEMA');
  });
});

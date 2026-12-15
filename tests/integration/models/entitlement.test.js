import entitlement from 'models/entitlement.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('models/entitlement — grant (upsert)', () => {
  test('insere nova entitlement', async () => {
    const { entitlement: created, duplicated } = await entitlement.grant({
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_1',
    });

    expect(duplicated).toBe(false);
    expect(created.provider_ref).toBe('sub_test_1');
    expect(created.revoked_at).toBeNull();
    // default PLAN_DURATION_DAYS: monthly → ~30 dias
    expect(new Date(created.expires_at) > new Date(Date.now() + 29 * 86_400_000)).toBe(true);
  });

  test('replay idêntico não duplica', async () => {
    const input = {
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_2',
    };
    await entitlement.grant(input);
    const second = await entitlement.grant(input);

    expect(second.duplicated).toBe(true);
  });

  test('expires_at maior estende; igual/menor não regride', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'annual', provider: 'stripe', provider_ref: 'sub_test_3' };
    const first = await entitlement.grant(input);
    const extended = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 400 * 86_400_000) });

    expect(extended.duplicated).toBe(false);
    expect(new Date(extended.entitlement.expires_at) > new Date(first.entitlement.expires_at)).toBe(true);

    const third = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 10 * 86_400_000) });

    expect(third.duplicated).toBe(true);
    expect(new Date(third.entitlement.expires_at)).toStrictEqual(new Date(extended.entitlement.expires_at));
  });

  test('revogada nunca volta por retry de evento pago', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'monthly', provider: 'stripe', provider_ref: 'sub_test_4' };
    await entitlement.grant(input);
    await entitlement.revokeByProviderRef('stripe', 'sub_test_4');

    const retry = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 90 * 86_400_000) });

    expect(retry.duplicated).toBe(true);
    expect(retry.entitlement.revoked_at).not.toBeNull();
  });
});

describe('models/entitlement — revokeWithTombstone', () => {
  test('sem linha prévia cria a linha já revogada (ordem invertida)', async () => {
    const user = await orchestrator.createUser();
    const tombstone = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_5',
      user_id: user.id,
      plan: 'monthly',
    });

    expect(tombstone.revoked_at).not.toBeNull();
    expect(tombstone.expires_at).not.toBeNull();

    const laterPaid = await entitlement.grant({
      user_id: user.id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_5',
      expires_at: new Date(Date.now() + 30 * 86_400_000),
    });

    expect(laterPaid.duplicated).toBe(true);
    expect(laterPaid.entitlement.revoked_at).not.toBeNull();
  });

  test('com linha ativa apenas preenche revoked_at (idempotente)', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'annual', provider: 'stripe', provider_ref: 'sub_test_6' };
    await entitlement.grant(input);

    const first = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_6',
      user_id: user.id,
      plan: 'annual',
    });
    const second = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_6',
      user_id: user.id,
      plan: 'annual',
    });

    expect(first.revoked_at).not.toBeNull();
    expect(new Date(second.revoked_at)).toStrictEqual(new Date(first.revoked_at));
  });
});

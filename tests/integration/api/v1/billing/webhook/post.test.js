import crypto from 'node:crypto';

import database from 'infra/database.js';
import { signWebhookPayload as signStripeWebhookPayload } from 'infra/stripe.js';
import billing from 'models/billing.js';
import orchestrator from 'tests/orchestrator.js';

// Mesmo valor do processo do servidor de validação (gate do bloco 1).
const SECRET = 'whsec_test_local';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

function sign(rawBody) {
  return signStripeWebhookPayload(rawBody, SECRET);
}

function postStripeWebhook(event) {
  const rawBody = JSON.stringify(event);

  return fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': sign(rawBody) },
    body: rawBody,
  });
}

async function countEntitlements(providerRef) {
  const result = await database.query({
    text: 'SELECT * FROM entitlements WHERE provider = $1 AND provider_ref = $2;',
    values: ['stripe', providerRef],
  });

  return result.rows;
}

describe('POST /api/v1/billing/webhook (stripe)', () => {
  test('invoice.paid cria entitlement; replay não duplica; novo período estende', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_1';
    const event = {
      id: 'evt_1',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
        },
      },
    };

    const first = await postStripeWebhook(event);
    const firstBody = await first.json();

    expect(first.status).toBe(200);
    expect(firstBody.received).toBe(true);
    expect(firstBody.duplicated).toBe(false);
    expect(await countEntitlements(subscriptionId)).toHaveLength(1);

    const replay = await postStripeWebhook(event);
    expect((await replay.json()).duplicated).toBe(true);

    const extended = await postStripeWebhook({
      ...event,
      id: 'evt_2',
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
          lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 60 * 86_400 } }] },
        },
      },
    });

    expect((await extended.json()).duplicated).toBe(false);
  });

  test('deleted antes de qualquer paid cria tombstone e paid posterior não concede', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_2';

    const deleted = await postStripeWebhook({
      id: 'evt_3',
      type: 'customer.subscription.deleted',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: { id: subscriptionId, metadata: { user_id: user.id, plan: 'monthly' } },
      },
    });

    expect(deleted.status).toBe(200);

    const rows = await countEntitlements(subscriptionId);

    expect(rows).toHaveLength(1);
    expect(rows[0].revoked_at).not.toBeNull();

    const laterPaid = await postStripeWebhook({
      id: 'evt_4',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
        },
      },
    });
    const laterPaidBody = await laterPaid.json();

    expect(laterPaidBody.duplicated).toBe(true);
    expect(laterPaidBody.entitlement.revoked_at).not.toBeNull();
  });

  test('deleted após paid revoga e retry de paid não desfaz a revogação', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_3';
    const paid = {
      id: 'evt_5',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'annual' } } },
        },
      },
    };

    await postStripeWebhook(paid);

    await postStripeWebhook({
      id: 'evt_6',
      type: 'customer.subscription.deleted',
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: subscriptionId, metadata: { user_id: user.id, plan: 'annual' } } },
    });

    const retry = await postStripeWebhook(paid);
    const retryBody = await retry.json();

    expect(retryBody.duplicated).toBe(true);
    expect(retryBody.entitlement.revoked_at).not.toBeNull();
  });

  test('assinatura inválida → 401; caminho legado roteia, verifica HMAC e guard dev+produção devolve 503', async () => {
    const tampered = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' },
      body: JSON.stringify({ id: 'evt_x', type: 'invoice.paid', data: { object: {} } }),
    });

    expect(tampered.status).toBe(401);

    const legacyBody = JSON.stringify({
      event_type: 'subscription.paid',
      provider: 'dev',
      provider_ref: `dev_${crypto.randomUUID()}`,
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
    });

    const legacy = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tabnews-signature': billing.signWebhookPayload(legacyBody, 'whsec_test_local'),
      },
      body: legacyBody,
    });

    // O bundle do `next build` inlineia NODE_ENV='production'; o caminho
    // legado (sem `stripe-signature`) verifica o HMAC e então o guard
    // dev+produção do model dispara: 503 preservado pelo onErrorHandler.
    expect(legacy.status).toBe(503);
    const legacyError = await legacy.json();
    expect(legacyError.error_location_code).toBe('MODEL:BILLING:PROCESS_WEBHOOK:DEV_PROVIDER_IN_PRODUCTION');
  });
});

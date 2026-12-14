import { randomUUID } from 'node:crypto';

import database from 'infra/database.js';
import entitlement from 'models/entitlement.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

// `orchestrator.createContent` não repassa `kind`, então o campo é definido
// direto no banco para transformar o conteúdo em análise premium.
async function createAnalysis(owner) {
  const content = await orchestrator.createContent({
    owner_id: owner.id,
    title: 'Análise premium',
    body: 'p1\n\np2\n\np3\n\np4',
    status: 'published',
  });

  await database.query({
    text: 'UPDATE contents SET kind = $1 WHERE id = $2;',
    values: ['analysis', content.id],
  });

  return content;
}

test('anônimo recebe preview e is_premium', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`);
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.body).toBe('p1\n\np2\n\np3');
  expect(body.is_premium).toBe(true);
  expect(response.headers.get('cache-control')).toContain('s-maxage=10');
});

test('assinante recebe o texto completo', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-owner-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);
  const subscriber = await orchestrator.createUser({
    email: `paywall-sub-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  await orchestrator.activateUser(subscriber);
  await entitlement.grant({ user_id: subscriber.id, plan: 'monthly', provider: 'dev', provider_ref: randomUUID() });
  const sessionObject = await orchestrator.createSession(subscriber);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`, {
    headers: { cookie: `session_id=${sessionObject.token}` },
  });
  const body = await response.json();
  expect(body.body).toBe('p1\n\np2\n\np3\n\np4');
  expect(body.is_premium).toBeUndefined();
  expect(response.headers.get('cache-control')).toContain('no-store');
});

test('cookie de sessão inválido não quebra a leitura pública', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-stale-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`, {
    headers: { cookie: 'session_id=token-invalido' },
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.is_premium).toBe(true);
  expect(response.headers.get('cache-control')).toContain('no-store');
});

describe('GET /api/v1/contents/[username]/[slug]/full', () => {
  test('anônimo recebe 401', async () => {
    const owner = await orchestrator.createUser({
      email: `full-anon-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`);
    expect(response.status).toBe(401);
  });

  test('autenticado sem entitlement recebe 403', async () => {
    const owner = await orchestrator.createUser({
      email: `full-nosub-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const reader = await orchestrator.createUser({
      email: `full-reader-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    await orchestrator.activateUser(reader);
    const sessionObject = await orchestrator.createSession(reader);

    const response = await fetch(
      `${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`,
      {
        headers: { cookie: `session_id=${sessionObject.token}` },
      },
    );
    expect(response.status).toBe(403);
  });

  test('assinante recebe o body completo', async () => {
    const owner = await orchestrator.createUser({
      email: `full-owner-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const subscriber = await orchestrator.createUser({
      email: `full-sub-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    await orchestrator.activateUser(subscriber);
    await entitlement.grant({ user_id: subscriber.id, plan: 'monthly', provider: 'dev', provider_ref: randomUUID() });
    const sessionObject = await orchestrator.createSession(subscriber);

    const response = await fetch(
      `${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`,
      {
        headers: { cookie: `session_id=${sessionObject.token}` },
      },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.body).toBe('p1\n\np2\n\np3\n\np4');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });
});

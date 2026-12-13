import { randomUUID } from 'node:crypto';

import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

async function createUserWithSession(emailLocalPart) {
  const user = await orchestrator.createUser({
    email: `${emailLocalPart}-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  await orchestrator.activateUser(user);
  const sessionObject = await orchestrator.createSession(user);
  return { user, sessionObject };
}

test('não permite que outro usuário assuma um endpoint existente', async () => {
  const first = await createUserWithSession('push-first');
  const second = await createUserWithSession('push-second');
  const endpoint = `https://push.example.com/${randomUUID()}`;
  const subscription = { endpoint, p256dh: 'p256dh-key', push_auth: 'auth-key' };

  const firstPost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${first.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(firstPost.status).toBe(201);

  const secondPost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${second.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(secondPost.status).toBe(409);
  const secondPostBody = await secondPost.json();
  expect(secondPostBody.error_location_code).toBe(
    'MODEL:PUSH_SUBSCRIPTION:CREATE_OR_UPDATE:ENDPOINT_OWNED_BY_ANOTHER_USER',
  );

  const firstRepost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${first.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(firstRepost.status).toBe(201);
});

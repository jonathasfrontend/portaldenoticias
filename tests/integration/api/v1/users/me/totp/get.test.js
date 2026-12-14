import { randomUUID } from 'node:crypto';

import userTotp from 'models/user-totp.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

async function createActivatedUserWithSession() {
  const email = `totp-${randomUUID()}@example.com`;

  const user = await orchestrator.createUser({
    email,
    password: 'ValidPassword',
  });

  await orchestrator.activateUser(user);

  const sessionObject = await orchestrator.createSession(user);

  return { user, sessionObject, email };
}

async function getStatus(sessionObject) {
  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp`, {
    method: 'GET',
    headers: {
      cookie: `session_id=${sessionObject.token}`,
    },
  });

  return { response, responseBody: await response.json() };
}

describe('GET /api/v1/users/me/totp', () => {
  it('deve exigir autenticação', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp`, {
      method: 'GET',
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve retornar enabled false e 0 códigos antes de qualquer setup', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const { response, responseBody } = await getStatus(sessionObject);

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual({
      enabled: false,
      recovery_codes_remaining: 0,
    });
  });

  it('deve retornar enabled false com setup pendente', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const setupResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ password: 'ValidPassword' }),
    });

    expect(setupResponse.status).toBe(200);

    const { response, responseBody } = await getStatus(sessionObject);

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual({
      enabled: false,
      recovery_codes_remaining: 0,
    });
  });

  it('deve retornar enabled true e 8 códigos após ativar', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const setupResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ password: 'ValidPassword' }),
    });

    const { secret } = await setupResponse.json();

    const enableResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: userTotp.generateCode({ secret }) }),
    });

    expect(enableResponse.status).toBe(200);

    const { response, responseBody } = await getStatus(sessionObject);

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual({
      enabled: true,
      recovery_codes_remaining: 8,
    });
  });
});

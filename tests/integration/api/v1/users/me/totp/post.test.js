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

async function setupTotp({ sessionObject }) {
  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: `session_id=${sessionObject.token}`,
    },
    body: JSON.stringify({ password: 'ValidPassword' }),
  });

  expect(response.status).toBe(200);

  return await response.json();
}

function generateWrongCode(validCode) {
  const anotherSecret = userTotp.generateSecret();
  let wrongCode = userTotp.generateCode({ secret: anotherSecret });

  while (wrongCode === validCode) {
    wrongCode = userTotp.generateCode({ secret: anotherSecret });
  }

  return wrongCode;
}

describe('POST /api/v1/users/me/totp/setup', () => {
  it('deve exigir autenticação', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: 'ValidPassword' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve devolver secret e uri com a senha correta', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ password: 'ValidPassword' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.secret).toMatch(/^[A-Z2-7]{32,}$/);
    expect(responseBody.uri).toContain('otpauth://totp/');
  });

  it('deve rejeitar senha incorreta com 401', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ password: 'WrongPassword' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve rejeitar payload sem senha com 400', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({}),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(400);
    expect(responseBody.name).toBe('ValidationError');
  });
});

describe('POST /api/v1/users/me/totp/enable', () => {
  it('deve exigir autenticação', async () => {
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve rejeitar enable sem setup prévio com 409', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(409);
    expect(responseBody.name).toBe('ConflictError');
  });

  it('deve ativar o 2FA com o código do segredo pendente e devolver 8 códigos de recuperação', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const { secret } = await setupTotp({ sessionObject });
    const code = userTotp.generateCode({ secret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.recovery_codes).toHaveLength(8);

    for (const recoveryCode of responseBody.recovery_codes) {
      expect(recoveryCode).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    }

    expect(Date.parse(responseBody.enabled_at)).not.toBeNaN();
  });

  it('deve rejeitar código inválido com 401', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const { secret } = await setupTotp({ sessionObject });
    const code = userTotp.generateCode({ secret });
    const wrongCode = generateWrongCode(code);

    // Uma única tentativa: o modelo bloqueia após 3 falhas na janela.
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: wrongCode }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });
});

describe('POST /api/v1/users/me/totp/disable', () => {
  it('deve exigir autenticação', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: 'ValidPassword', code: '123456' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve rejeitar payload sem senha com 400', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const { secret } = await setupTotp({ sessionObject });
    const code = userTotp.generateCode({ secret });

    const enableResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code }),
    });

    expect(enableResponse.status).toBe(200);

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: userTotp.generateCode({ secret }) }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(400);
    expect(responseBody.name).toBe('ValidationError');
  });

  it('deve desativar o 2FA com senha e código TOTP e zerar o status', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const { secret } = await setupTotp({ sessionObject });
    const code = userTotp.generateCode({ secret });

    const enableResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code }),
    });

    expect(enableResponse.status).toBe(200);

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({
        password: 'ValidPassword',
        code: userTotp.generateCode({ secret }),
      }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.disabled).toBe(true);

    const statusResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp`, {
      method: 'GET',
      headers: {
        cookie: `session_id=${sessionObject.token}`,
      },
    });

    const statusResponseBody = await statusResponse.json();

    expect(statusResponseBody).toStrictEqual({
      enabled: false,
      recovery_codes_remaining: 0,
    });
  });

  it('deve desativar o 2FA com senha e código de recuperação', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const { secret } = await setupTotp({ sessionObject });
    const code = userTotp.generateCode({ secret });

    const enableResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code }),
    });

    const enableResponseBody = await enableResponse.json();

    expect(enableResponse.status).toBe(200);

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({
        password: 'ValidPassword',
        code: enableResponseBody.recovery_codes[0].toLowerCase(),
      }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.disabled).toBe(true);
  });
});

describe('limitador de tentativas de senha no setup', () => {
  it('deve bloquear com 429 após 5 senhas erradas', async () => {
    const { sessionObject } = await createActivatedUserWithSession();

    for (let attempt = 1; attempt <= 5; attempt++) {
      const wrongResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `session_id=${sessionObject.token}`,
        },
        body: JSON.stringify({ password: 'WrongPassword' }),
      });

      expect(wrongResponse.status).toBe(401);
    }

    const blockedResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ password: 'ValidPassword' }),
    });

    const blockedResponseBody = await blockedResponse.json();

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponseBody.name).toBe('TooManyRequestsError');
  });
});

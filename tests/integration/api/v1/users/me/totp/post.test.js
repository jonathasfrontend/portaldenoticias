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

function generateWrongCode(validCode) {
  const anotherSecret = userTotp.generateSecret();
  let wrongCode = userTotp.generateCode({ secret: anotherSecret });

  while (wrongCode === validCode) {
    wrongCode = userTotp.generateCode({ secret: anotherSecret });
  }

  return wrongCode;
}

describe('POST /api/v1/users/me/totp/enable', () => {
  it('deve exigir autenticação', async () => {
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ secret, code }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve ativar o 2FA e devolver a URI otpauth', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.uri).toContain('otpauth://totp/');
    expect(Date.parse(responseBody.enabled_at)).not.toBeNaN();
  });

  it('não deve trocar o segredo quando o 2FA já está ativado', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const firstSecret = userTotp.generateSecret();
    const firstCode = userTotp.generateCode({ secret: firstSecret });

    const firstResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret: firstSecret, code: firstCode }),
    });

    expect(firstResponse.status).toBe(200);

    const secondSecret = userTotp.generateSecret();
    const secondCode = userTotp.generateCode({ secret: secondSecret });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret: secondSecret, code: secondCode }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(409);
    expect(responseBody.name).toBe('ConflictError');
  });

  it('deve rejeitar código inválido com 401', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });
    const wrongCode = generateWrongCode(code);

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code: wrongCode }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve rejeitar payload sem código com 400', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(400);
    expect(responseBody.name).toBe('ValidationError');
  });
});

describe('POST /api/v1/users/me/totp/verify', () => {
  it('deve exigir autenticação', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: '123456' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve validar um código correto', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: userTotp.generateCode({ secret }) }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.valid).toBe(true);
  });

  it('deve rejeitar código inválido com 401', async () => {
    const { sessionObject } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: generateWrongCode(code) }),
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
      body: JSON.stringify({ code: '123456' }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');
  });

  it('deve desativar o 2FA quando o código é válido', async () => {
    const { sessionObject, email } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: userTotp.generateCode({ secret }) }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(responseBody.disabled).toBe(true);

    const loginResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
      }),
    });

    expect(loginResponse.status).toBe(201);
  });

  it('deve rejeitar código inválido com 401 e manter o 2FA ativo', async () => {
    const { sessionObject, email } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/disable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ code: generateWrongCode(code) }),
    });

    const responseBody = await response.json();

    expect(response.status).toBe(401);
    expect(responseBody.name).toBe('UnauthorizedError');

    const loginResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
      }),
    });

    expect(loginResponse.status).toBe(401);
  });
});

describe('POST /api/v1/sessions com 2FA ativo', () => {
  it('deve exigir o código de 2FA no login', async () => {
    const { sessionObject, email } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const responseWithoutCode = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
      }),
    });

    expect(responseWithoutCode.status).toBe(401);

    const responseWithWrongCode = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
        code: generateWrongCode(code),
      }),
    });

    expect(responseWithWrongCode.status).toBe(401);

    const responseWithValidCode = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
        code: userTotp.generateCode({ secret }),
      }),
    });

    expect(responseWithValidCode.status).toBe(201);
  });

  it('deve bloquear com 429 depois de 3 códigos inválidos, mesmo com código correto', async () => {
    const { sessionObject, email } = await createActivatedUserWithSession();
    const secret = userTotp.generateSecret();
    const code = userTotp.generateCode({ secret });

    await fetch(`${orchestrator.webserverUrl}/api/v1/users/me/totp/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        cookie: `session_id=${sessionObject.token}`,
      },
      body: JSON.stringify({ secret, code }),
    });

    const wrongCode = generateWrongCode(code);

    for (let attempt = 1; attempt <= 3; attempt++) {
      const wrongResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password: 'ValidPassword',
          code: wrongCode,
        }),
      });

      expect(wrongResponse.status).toBe(401);
    }

    const responseWithValidCode = await fetch(`${orchestrator.webserverUrl}/api/v1/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: 'ValidPassword',
        code: userTotp.generateCode({ secret }),
      }),
    });

    expect(responseWithValidCode.status).toBe(429);
  });
});

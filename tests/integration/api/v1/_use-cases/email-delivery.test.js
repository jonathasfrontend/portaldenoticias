import { randomUUID } from 'node:crypto';

import activation from 'models/activation.js';
import user from 'models/user.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

beforeEach(async () => {
  await orchestrator.deleteAllEmails();
});

describe('Fase 0A - Item 5: entrega de e-mail', () => {
  test('POST /api/v1/users envia e-mail de ativaÃ§Ã£o e o link confirma a conta', async () => {
    const email = `activation-${randomUUID()}@example.com`;
    const username = `user${randomUUID().replaceAll('-', '').slice(0, 12)}`;

    const createUserResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username,
        email,
        password: 'ValidPassword',
      }),
    });

    expect.soft(createUserResponse.status).toBe(201);

    const activationEmail = await orchestrator.waitForFirstEmail();

    expect(activationEmail.recipients[0].includes(email)).toBe(true);
    expect(activationEmail.subject).toBe('Ative seu cadastro no MARCO');

    const createdUser = await user.findOneByEmail(email);
    const activationToken = await activation.findOneTokenByUserId(createdUser.id);

    expect(activationEmail.text).toContain(activation.getActivationPageEndpoint(activationToken.id));
    expect(activationEmail.html).toContain(activation.getActivationPageEndpoint(activationToken.id));

    const activationResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/activation`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token_id: activationToken.id,
      }),
    });

    expect.soft(activationResponse.status).toBe(200);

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

    expect.soft(loginResponse.status).toBe(201);
  });

  test('POST /api/v1/recovery envia e-mail de recuperaÃ§Ã£o', async () => {
    const email = `recovery-${randomUUID()}@example.com`;
    const username = `user${randomUUID().replaceAll('-', '').slice(0, 12)}`;

    await fetch(`${orchestrator.webserverUrl}/api/v1/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username,
        email,
        password: 'ValidPassword',
      }),
    });

    await orchestrator.waitForFirstEmail();
    await orchestrator.deleteAllEmails();

    const createdUser = await user.findOneByEmail(email);
    await orchestrator.activateUser(createdUser);

    const recoveryResponse = await fetch(`${orchestrator.webserverUrl}/api/v1/recovery`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
      }),
    });

    expect.soft(recoveryResponse.status).toBe(201);

    const recoveryEmail = await orchestrator.waitForFirstEmail();

    expect(recoveryEmail.recipients[0].includes(email)).toBe(true);
    expect(recoveryEmail.subject).toBe('RecuperaÃ§Ã£o de Senha');
    expect(recoveryEmail.text).toContain(username);
    expect(recoveryEmail.html).toContain(username);
  });
});

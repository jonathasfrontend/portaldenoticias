import { sendNotification as webpushSendNotification, setVapidDetails as webpushSetVapidDetails } from 'web-push';

import { ConflictError } from 'errors';
import database from 'infra/database.js';
import validator from 'models/validator.js';

let vapidConfigured = false;

function configureVapid() {
  if (vapidConfigured) return true;

  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:nao-responda@marco.local';

  if (!publicKey || !privateKey) {
    return false;
  }

  webpushSetVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

async function createOrUpdate(postedSubscription, userAgent, options = {}) {
  const cleanValues = validator(
    {
      id: postedSubscription?.user_id,
      endpoint: postedSubscription?.endpoint,
      p256dh: postedSubscription?.keys?.p256dh ?? postedSubscription?.p256dh,
      push_auth: postedSubscription?.keys?.auth ?? postedSubscription?.push_auth ?? postedSubscription?.auth,
      user_agent: userAgent ?? null,
    },
    {
      id: 'required',
      endpoint: 'required',
      p256dh: 'required',
      push_auth: 'required',
      user_agent: 'optional',
    },
  );

  const query = {
    text: `
      INSERT INTO push_subscriptions
        (user_id, endpoint, p256dh, auth, user_agent)
      VALUES
        ($1, $2, $3, $4, $5)
      ON CONFLICT
        (endpoint)
      DO UPDATE SET
        user_id = EXCLUDED.user_id,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent
      WHERE
        push_subscriptions.user_id = EXCLUDED.user_id
      RETURNING
        id,
        endpoint,
        created_at
      ;`,
    values: [cleanValues.id, cleanValues.endpoint, cleanValues.p256dh, cleanValues.push_auth, cleanValues.user_agent],
  };

  const results = await database.query(query, options);

  // O WHERE acima faz o UPDATE não acontecer quando o endpoint pertence a
  // outro usuário (SEC-010): sem linhas de volta, a inscrição é de outra pessoa.
  if (results.rows.length === 0) {
    throw new ConflictError({
      message: `Este endpoint de push já está registrado por outro usuário.`,
      action: `Verifique se você está usando o navegador correto ou remova a inscrição antiga antes de registrar este endpoint.`,
      errorLocationCode: 'MODEL:PUSH_SUBSCRIPTION:CREATE_OR_UPDATE:ENDPOINT_OWNED_BY_ANOTHER_USER',
    });
  }

  return results.rows[0];
}

async function removeByEndpoint(userId, endpoint, options = {}) {
  const cleanValues = validator(
    { id: userId, endpoint },
    {
      id: 'required',
      endpoint: 'required',
    },
  );

  const query = {
    text: `
      DELETE FROM push_subscriptions
      WHERE
        user_id = $1
        AND endpoint = $2
      RETURNING
        endpoint
      ;`,
    values: [cleanValues.id, cleanValues.endpoint],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

async function findAll(options = {}) {
  const query = {
    text: `
      SELECT
        id,
        user_id,
        endpoint,
        p256dh,
        auth
      FROM
        push_subscriptions
      ;`,
  };

  const results = await database.query(query, options);
  return results.rows;
}

export const SEND_BATCH_SIZE = 100;
export const SEND_CONCURRENCY = 10;

export async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runner() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index]);
    }
  }

  // allSettled: nenhuma falha de worker derruba o lote (falha individual já é
  // tratada dentro do worker; isto é a segunda barreira).
  await Promise.allSettled(Array.from({ length: Math.min(concurrency, items.length) }, runner));

  return results;
}

async function sendOne(subscription, payload, options) {
  try {
    await webpushSendNotification(
      {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        },
      },
      JSON.stringify(payload),
    );

    return 'sent';
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      await removeExpiredSubscription(subscription.endpoint, options);
    }

    return 'failed';
  }
}

async function sendToAll(payload, options = {}) {
  if (!configureVapid()) {
    return { sent: 0, failed: 0, skipped: 'vapid-not-configured' };
  }

  const subscriptionsFound = await findAll(options);

  let sent = 0;
  let failed = 0;

  for (let index = 0; index < subscriptionsFound.length; index += SEND_BATCH_SIZE) {
    const batch = subscriptionsFound.slice(index, index + SEND_BATCH_SIZE);
    const outcomes = await runWithConcurrency(batch, SEND_CONCURRENCY, (subscription) =>
      sendOne(subscription, payload, options),
    );

    for (const outcome of outcomes) {
      if (outcome === 'sent') {
        sent++;
      } else {
        failed++;
      }
    }
  }

  return { sent, failed };
}

async function removeExpiredSubscription(endpoint, options = {}) {
  const query = {
    text: `
      DELETE FROM push_subscriptions
      WHERE
        endpoint = $1
      ;`,
    values: [endpoint],
  };

  await database.query(query, options);
}

export default Object.freeze({
  createOrUpdate,
  removeByEndpoint,
  findAll,
  sendToAll,
  runWithConcurrency,
  SEND_BATCH_SIZE,
  SEND_CONCURRENCY,
});

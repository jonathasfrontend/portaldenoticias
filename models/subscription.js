import { ValidationError } from 'errors';
import database from 'infra/database.js';
import email from 'infra/email.js';
import webserver from 'infra/webserver.js';
import content from 'models/content.js';
import { DailyDigestEmail } from 'models/transactional';
import validator from 'models/validator.js';

async function requestSubscription(postedSubscription) {
  const cleanValues = validator(postedSubscription, {
    email: 'required',
    frequency: 'optional',
  });

  const query = {
    text: `
      INSERT INTO subscriptions
        (email, frequency)
      VALUES
        ($1, $2)
      ON CONFLICT
        (email)
      DO UPDATE SET
        frequency = EXCLUDED.frequency,
        confirmation_token = gen_random_uuid(),
        confirmed_at = NULL,
        unsubscribed_at = NULL,
        opt_in_at = now()
      RETURNING
        email,
        frequency,
        confirmation_token,
        opt_in_at
      ;`,
    values: [cleanValues.email, cleanValues.frequency],
  };

  const results = await database.query(query);
  const subscription = results.rows[0];

  await sendConfirmationEmail(subscription);

  return {
    email: subscription.email,
    frequency: subscription.frequency,
    opt_in_at: subscription.opt_in_at,
  };
}

async function confirmByToken(token) {
  const cleanValues = validator({ token }, { token: 'required' });

  const query = {
    text: `
      UPDATE subscriptions
      SET
        confirmed_at = COALESCE(confirmed_at, now()),
        unsubscribed_at = NULL
      WHERE
        confirmation_token = $1
      RETURNING
        email,
        frequency,
        confirmed_at
      ;`,
    values: [cleanValues.token],
  };

  const results = await database.query(query);

  if (results.rowCount === 0) {
    throw new ValidationError({
      message: `O token de confirmação da newsletter não foi encontrado.`,
      action: `Verifique se o link está correto ou assine novamente.`,
      stack: new Error().stack,
      errorLocationCode: 'MODEL:SUBSCRIPTION:CONFIRM:TOKEN_NOT_FOUND',
      key: 'token',
    });
  }

  return results.rows[0];
}

async function unsubscribeByToken(token) {
  const cleanValues = validator({ token }, { token: 'required' });

  const query = {
    text: `
      UPDATE subscriptions
      SET
        unsubscribed_at = COALESCE(unsubscribed_at, now())
      WHERE
        confirmation_token = $1
      RETURNING
        email,
        unsubscribed_at
      ;`,
    values: [cleanValues.token],
  };

  const results = await database.query(query);

  if (results.rowCount === 0) {
    throw new ValidationError({
      message: `O token de descadastro da newsletter não foi encontrado.`,
      action: `Verifique se o link está correto.`,
      stack: new Error().stack,
      errorLocationCode: 'MODEL:SUBSCRIPTION:UNSUBSCRIBE:TOKEN_NOT_FOUND',
      key: 'token',
    });
  }

  return results.rows[0];
}

async function findAllConfirmed() {
  const query = {
    text: `
      SELECT
        id,
        email,
        frequency
      FROM
        subscriptions
      WHERE
        confirmed_at IS NOT NULL
        AND unsubscribed_at IS NULL
      ORDER BY
        opt_in_at ASC
      ;`,
  };

  const results = await database.query(query);
  return results.rows;
}

async function sendDailyDigest() {
  const subscriptionsFound = await findAllConfirmed();

  if (subscriptionsFound.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const contentsFound = await findDailyContents();

  if (contentsFound.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const contentsForEmail = contentsFound.map((contentFound) => ({
    title: contentFound.title,
    url: `${webserver.host}/${contentFound.owner_username}/${contentFound.slug}`,
  }));

  let sent = 0;
  let failed = 0;

  for (const subscription of subscriptionsFound) {
    try {
      const { html, text } = DailyDigestEmail({
        username: subscription.email.split('@')[0],
        contents: contentsForEmail,
      });

      await email.triggerSend({
        from: 'TabNews <contato@tabnews.com.br>',
        to: subscription.email,
        subject: 'Resumo diário do TabNews',
        html,
        text,
      });

      sent++;
    } catch {
      failed++;
    }
  }

  return { sent, failed };
}

async function findDailyContents() {
  const results = await content.findWithStrategy({
    strategy: 'new',
    where: {
      parent_id: null,
      status: 'published',
      type: ['content', 'news'],
    },
    attributes: {
      exclude: ['body'],
    },
    per_page: 10,
    page: 1,
  });

  return results.rows;
}

async function sendConfirmationEmail(subscription) {
  const confirmationLink = `${webserver.host}/newsletter/confirmar?token=${subscription.confirmation_token}`;

  const { html, text } = {
    html: `<p>Confirme sua inscrição na newsletter do TabNews:</p><p><a href="${confirmationLink}">${confirmationLink}</a></p>`,
    text: `Confirme sua inscrição na newsletter do TabNews:\n\n${confirmationLink}`,
  };

  await email.triggerSend({
    from: 'TabNews <contato@tabnews.com.br>',
    to: subscription.email,
    subject: 'Confirme sua inscrição na newsletter do TabNews',
    html,
    text,
  });
}

export default Object.freeze({
  requestSubscription,
  confirmByToken,
  unsubscribeByToken,
  findAllConfirmed,
  sendDailyDigest,
});

import * as OTPAuth from 'otpauth';

import { ConflictError, TooManyRequestsError, UnauthorizedError } from 'errors';
import database from 'infra/database.js';

const ISSUER = 'TabNews';
const ALGORITHM = 'SHA1';
const DIGITS = 6;
const PERIOD_IN_SECONDS = 30;
const VALIDATION_WINDOW = 1;
const MAX_FAILED_ATTEMPTS = 3;
const FAILED_ATTEMPTS_WINDOW_IN_MS = 5 * 60 * 1000;

const failedAttempts = new Map();

function createTotp(secret, label = ISSUER) {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label,
    algorithm: ALGORITHM,
    digits: DIGITS,
    period: PERIOD_IN_SECONDS,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

function generateSecret() {
  return new OTPAuth.Secret({ size: 20 }).base32;
}

function buildUri({ secret, username }) {
  return createTotp(secret, username).toString();
}

function generateCode({ secret }) {
  return createTotp(secret).generate();
}

function isValidCode({ secret, code }) {
  if (!secret || typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) return false;

  return createTotp(secret).validate({ token: code, window: VALIDATION_WINDOW }) !== null;
}

async function findByUserId(userId) {
  const query = {
    text: `SELECT * FROM user_totp_secrets WHERE user_id = $1;`,
    values: [userId],
  };

  const results = await database.query(query);
  return results.rows[0];
}

async function isEnabled(userId) {
  const storedSecret = await findByUserId(userId);
  return Boolean(storedSecret?.enabled_at);
}

async function enable({ userId, secret, code, username }) {
  if (!isValidCode({ secret, code })) {
    throw new UnauthorizedError({
      message: `O código informado não confere.`,
      action: `Verifique o código de 6 dígitos exibido pelo seu aplicativo autenticador e tente novamente.`,
      errorLocationCode: 'MODEL:USER_TOTP:ENABLE:INVALID_CODE',
    });
  }

  const query = {
    text: `
      INSERT INTO user_totp_secrets (user_id, secret, enabled_at)
      VALUES ($1, $2, now())
      ON CONFLICT (user_id) DO UPDATE SET secret = EXCLUDED.secret, enabled_at = now()
      WHERE user_totp_secrets.enabled_at IS NULL
      RETURNING enabled_at;
    `,
    values: [userId, secret],
  };

  const results = await database.query(query);

  if (results.rows.length === 0) {
    throw new ConflictError({
      message: `A autenticação de dois fatores já está ativada.`,
      action: `Desative a autenticação de dois fatores antes de configurar um novo autenticador.`,
      errorLocationCode: 'MODEL:USER_TOTP:ENABLE:ALREADY_ENABLED',
    });
  }

  clearFailedAttempts(userId);

  return {
    uri: buildUri({ secret, username }),
    enabledAt: results.rows[0].enabled_at,
  };
}

async function verify({ userId, code, secret }) {
  const storedRecord = secret ? null : await findByUserId(userId);
  const storedSecret = secret || storedRecord?.secret;

  if (!storedSecret) {
    throw new UnauthorizedError({
      message: `A autenticação de dois fatores não está ativada para este usuário.`,
      action: `Ative a autenticação de dois fatores antes de verificar o código.`,
      errorLocationCode: 'MODEL:USER_TOTP:VERIFY:NOT_ENABLED',
    });
  }

  assertNotRateLimited(userId);

  if (!isValidCode({ secret: storedSecret, code })) {
    registerFailedAttempt(userId);

    throw new UnauthorizedError({
      message: `O código informado não confere.`,
      action: `Verifique o código de 6 dígitos exibido pelo seu aplicativo autenticador e tente novamente.`,
      errorLocationCode: 'MODEL:USER_TOTP:VERIFY:INVALID_CODE',
    });
  }

  clearFailedAttempts(userId);
  return true;
}

async function disable({ userId, code }) {
  const storedSecret = await findByUserId(userId);

  if (!storedSecret?.enabled_at) {
    throw new UnauthorizedError({
      message: `A autenticação de dois fatores não está ativada para este usuário.`,
      action: `Verifique se a autenticação de dois fatores está ativada antes de desativá-la.`,
      errorLocationCode: 'MODEL:USER_TOTP:DISABLE:NOT_ENABLED',
    });
  }

  assertNotRateLimited(userId);

  if (!isValidCode({ secret: storedSecret.secret, code })) {
    registerFailedAttempt(userId);

    throw new UnauthorizedError({
      message: `O código informado não confere.`,
      action: `Verifique o código de 6 dígitos exibido pelo seu aplicativo autenticador e tente novamente.`,
      errorLocationCode: 'MODEL:USER_TOTP:DISABLE:INVALID_CODE',
    });
  }

  await database.query({
    text: `DELETE FROM user_totp_secrets WHERE user_id = $1;`,
    values: [userId],
  });

  clearFailedAttempts(userId);
}

function assertNotRateLimited(userId) {
  const previousAttempt = failedAttempts.get(userId);

  if (!previousAttempt) return;

  const now = Date.now();

  if (now - previousAttempt.firstAttemptAt >= FAILED_ATTEMPTS_WINDOW_IN_MS) {
    failedAttempts.delete(userId);
    return;
  }

  if (previousAttempt.count >= MAX_FAILED_ATTEMPTS) {
    throw new TooManyRequestsError({
      message: `Você excedeu o limite de tentativas com código inválido.`,
      action: `Aguarde alguns minutos antes de tentar novamente.`,
      errorLocationCode: 'MODEL:USER_TOTP:TOO_MANY_FAILED_ATTEMPTS',
    });
  }
}

function registerFailedAttempt(userId) {
  const now = Date.now();
  const previousAttempt = failedAttempts.get(userId);
  const isSameWindow = previousAttempt && now - previousAttempt.firstAttemptAt < FAILED_ATTEMPTS_WINDOW_IN_MS;
  const count = isSameWindow ? previousAttempt.count + 1 : 1;

  failedAttempts.set(userId, {
    count,
    firstAttemptAt: isSameWindow ? previousAttempt.firstAttemptAt : now,
  });

  if (count > MAX_FAILED_ATTEMPTS) {
    throw new TooManyRequestsError({
      message: `Você excedeu o limite de tentativas com código inválido.`,
      action: `Aguarde alguns minutos antes de tentar novamente.`,
      errorLocationCode: 'MODEL:USER_TOTP:TOO_MANY_FAILED_ATTEMPTS',
    });
  }
}

function clearFailedAttempts(userId) {
  failedAttempts.delete(userId);
}

export default Object.freeze({
  generateSecret,
  buildUri,
  generateCode,
  isValidCode,
  findByUserId,
  isEnabled,
  enable,
  verify,
  disable,
});

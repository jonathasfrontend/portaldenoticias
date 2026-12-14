import { randomInt } from 'node:crypto';
import * as OTPAuth from 'otpauth';

import { ConflictError, ServiceError, TooManyRequestsError, UnauthorizedError } from 'errors';
import database from 'infra/database.js';
import totpCrypto from 'infra/totp-crypto.js';

const { decryptSecret, encryptSecret, hashRecoveryCode } = totpCrypto;

const ISSUER = 'TabNews';
const ALGORITHM = 'SHA1';
const DIGITS = 6;
const PERIOD_IN_SECONDS = 30;
const VALIDATION_WINDOW = 1;

const MAX_FAILED_ATTEMPTS = 3;
const FAILED_ATTEMPTS_WINDOW_IN_MS = 5 * 60 * 1000;

const ENVELOPE_PREFIX = 'v1.';
const RECOVERY_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_CODE_LENGTH = 8;
const RECOVERY_CODE_COUNT = 8;

const TOTP_CODE_PATTERN = /^\d{6}$/;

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
  if (!secret || typeof code !== 'string' || !TOTP_CODE_PATTERN.test(code)) return false;

  return createTotp(secret).validate({ token: code, window: VALIDATION_WINDOW }) !== null;
}

function isTotpCode(code) {
  return typeof code === 'string' && TOTP_CODE_PATTERN.test(code);
}

function createRecoveryCode() {
  let characters = '';

  for (let index = 0; index < RECOVERY_CODE_LENGTH; index++) {
    characters += RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)];
  }

  return `${characters.slice(0, RECOVERY_CODE_LENGTH / 2)}-${characters.slice(RECOVERY_CODE_LENGTH / 2)}`;
}

function createRecoveryCodes() {
  const recoveryCodes = new Set();

  while (recoveryCodes.size < RECOVERY_CODE_COUNT) {
    recoveryCodes.add(createRecoveryCode());
  }

  return Array.from(recoveryCodes);
}

function buildAlreadyEnabledError() {
  return new ConflictError({
    message: `A autenticação de dois fatores já está ativada.`,
    action: `Desative a autenticação de dois fatores antes de configurar um novo autenticador.`,
    errorLocationCode: 'MODEL:USER_TOTP:CREATE_SETUP:ALREADY_ENABLED',
  });
}

function buildNotSetUpError() {
  return new ConflictError({
    message: `A autenticação de dois fatores ainda não foi configurada.`,
    action: `Configure a autenticação de dois fatores antes de ativá-la.`,
    errorLocationCode: 'MODEL:USER_TOTP:ENABLE:NOT_SET_UP',
  });
}

function buildEnableAlreadyEnabledError() {
  return new ConflictError({
    message: `A autenticação de dois fatores já está ativada.`,
    action: `Desative a autenticação de dois fatores antes de configurar um novo autenticador.`,
    errorLocationCode: 'MODEL:USER_TOTP:ENABLE:ALREADY_ENABLED',
  });
}

function buildNotEnabledError(errorLocationCode) {
  return new UnauthorizedError({
    message: `A autenticação de dois fatores não está ativada para este usuário.`,
    action: `Ative a autenticação de dois fatores antes de verificar o código.`,
    errorLocationCode,
  });
}

function buildInvalidCodeError(errorLocationCode) {
  return new UnauthorizedError({
    message: `O código informado não confere.`,
    action: `Verifique o código exibido pelo seu aplicativo autenticador ou utilize um código de recuperação válido e tente novamente.`,
    errorLocationCode,
  });
}

function buildTooManyRequestsError() {
  return new TooManyRequestsError({
    message: `Você excedeu o limite de tentativas com código inválido.`,
    action: `Aguarde alguns minutos antes de tentar novamente.`,
    errorLocationCode: 'MODEL:USER_TOTP:TOO_MANY_FAILED_ATTEMPTS',
  });
}

function isWithinFailedAttemptsWindow(lastFailedAt) {
  if (!lastFailedAt) return false;

  return Date.now() - new Date(lastFailedAt).getTime() < FAILED_ATTEMPTS_WINDOW_IN_MS;
}

function assertNotRateLimited(record) {
  if (!record || record.failed_attempts < MAX_FAILED_ATTEMPTS) return;
  if (!isWithinFailedAttemptsWindow(record.last_failed_at)) return;

  throw buildTooManyRequestsError();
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

async function createSetup({ userId, username }) {
  const existingRecord = await findByUserId(userId);

  if (existingRecord?.enabled_at) {
    throw buildAlreadyEnabledError();
  }

  const secret = generateSecret();
  const encryptedSecret = encryptSecret(secret);

  const query = {
    text: `
      INSERT INTO user_totp_secrets (user_id, secret, enabled_at, failed_attempts, last_failed_at)
      VALUES ($1, $2, NULL, 0, NULL)
      ON CONFLICT (user_id) DO UPDATE SET
        secret = EXCLUDED.secret,
        enabled_at = NULL,
        failed_attempts = 0,
        last_failed_at = NULL
      WHERE user_totp_secrets.enabled_at IS NULL
      RETURNING user_id;
    `,
    values: [userId, encryptedSecret],
  };

  const results = await database.query(query);

  if (results.rows.length === 0) {
    throw buildAlreadyEnabledError();
  }

  return {
    secret,
    uri: buildUri({ secret, username }),
  };
}

async function enable({ userId, code }) {
  const record = await findByUserId(userId);

  if (!record) {
    throw buildNotSetUpError();
  }

  if (record.enabled_at) {
    throw buildEnableAlreadyEnabledError();
  }

  const secret = decryptSecret(record.secret);

  if (!isValidCode({ secret, code })) {
    throw buildInvalidCodeError('MODEL:USER_TOTP:ENABLE:INVALID_CODE');
  }

  const recoveryCodes = createRecoveryCodes();

  const enabledAt = await withTransaction(async (transaction) => {
    const results = await database.query(
      {
        text: `
          UPDATE user_totp_secrets
          SET enabled_at = now(), failed_attempts = 0, last_failed_at = NULL
          WHERE user_id = $1 AND enabled_at IS NULL
          RETURNING enabled_at;
        `,
        values: [userId],
      },
      { transaction },
    );

    if (results.rows.length === 0) {
      throw buildEnableAlreadyEnabledError();
    }

    await replaceRecoveryCodes({ userId, recoveryCodes, transaction });

    return results.rows[0].enabled_at;
  });

  return {
    enabledAt,
    recoveryCodes,
  };
}

async function verify({ userId, code }) {
  const record = await findByUserId(userId);

  if (!record?.enabled_at) {
    throw buildNotEnabledError('MODEL:USER_TOTP:VERIFY:NOT_ENABLED');
  }

  assertNotRateLimited(record);

  if (isTotpCode(code)) {
    const secret = decryptSecret(record.secret);

    if (isValidCode({ secret, code })) {
      await resetFailedAttempts(userId);
      await reencryptLegacySecret({ userId, storedSecret: record.secret, plainSecret: secret });
      return true;
    }
  } else if (await consumeRecoveryCode({ userId, code })) {
    await resetFailedAttempts(userId);
    return true;
  }

  await registerFailedAttempt(userId);

  throw buildInvalidCodeError('MODEL:USER_TOTP:VERIFY:INVALID_CODE');
}

async function verifyRecoveryCode({ userId, code }) {
  const record = await findByUserId(userId);

  if (!record?.enabled_at) {
    throw buildNotEnabledError('MODEL:USER_TOTP:VERIFY_RECOVERY_CODE:NOT_ENABLED');
  }

  assertNotRateLimited(record);

  if (await consumeRecoveryCode({ userId, code })) {
    await resetFailedAttempts(userId);
    return true;
  }

  await registerFailedAttempt(userId);

  throw buildInvalidCodeError('MODEL:USER_TOTP:VERIFY_RECOVERY_CODE:INVALID_CODE');
}

async function disable({ userId, code }) {
  const record = await findByUserId(userId);

  if (!record?.enabled_at) {
    throw buildNotEnabledError('MODEL:USER_TOTP:DISABLE:NOT_ENABLED');
  }

  assertNotRateLimited(record);

  if (isTotpCode(code)) {
    const secret = decryptSecret(record.secret);

    if (!isValidCode({ secret, code })) {
      await registerFailedAttempt(userId);
      throw buildInvalidCodeError('MODEL:USER_TOTP:DISABLE:INVALID_CODE');
    }
  } else if (!(await consumeRecoveryCode({ userId, code }))) {
    await registerFailedAttempt(userId);
    throw buildInvalidCodeError('MODEL:USER_TOTP:DISABLE:INVALID_CODE');
  }

  await withTransaction(async (transaction) => {
    await database.query(
      {
        text: `DELETE FROM user_totp_secrets WHERE user_id = $1;`,
        values: [userId],
      },
      { transaction },
    );

    await database.query(
      {
        text: `DELETE FROM user_totp_recovery_codes WHERE user_id = $1;`,
        values: [userId],
      },
      { transaction },
    );
  });
}

async function getStatus({ userId }) {
  const record = await findByUserId(userId);
  const results = await database.query({
    text: `SELECT COUNT(*) FROM user_totp_recovery_codes WHERE user_id = $1 AND used_at IS NULL;`,
    values: [userId],
  });

  return {
    enabled: Boolean(record?.enabled_at),
    recoveryCodesRemaining: Number(results.rows[0]?.count ?? 0),
  };
}

async function generateRecoveryCodes({ userId }) {
  const recoveryCodes = createRecoveryCodes();

  await withTransaction(async (transaction) => {
    await replaceRecoveryCodes({ userId, recoveryCodes, transaction });
  });

  return recoveryCodes;
}

async function replaceRecoveryCodes({ userId, recoveryCodes, transaction }) {
  await database.query(
    {
      text: `DELETE FROM user_totp_recovery_codes WHERE user_id = $1;`,
      values: [userId],
    },
    { transaction },
  );

  for (const recoveryCode of recoveryCodes) {
    await database.query(
      {
        text: `INSERT INTO user_totp_recovery_codes (user_id, code_hash) VALUES ($1, $2);`,
        values: [userId, hashRecoveryCode(recoveryCode)],
      },
      { transaction },
    );
  }
}

async function consumeRecoveryCode({ userId, code }) {
  const results = await database.query({
    text: `
      UPDATE user_totp_recovery_codes
      SET used_at = now()
      WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
      RETURNING id;
    `,
    values: [userId, hashRecoveryCode(code)],
  });

  return results.rows.length > 0;
}

async function registerFailedAttempt(userId) {
  await database.query({
    text: `
      UPDATE user_totp_secrets
      SET failed_attempts = CASE
        WHEN last_failed_at IS NULL OR last_failed_at < now() - interval '5 minutes' THEN 1
        ELSE failed_attempts + 1
      END,
      last_failed_at = now()
      WHERE user_id = $1
      RETURNING failed_attempts;
    `,
    values: [userId],
  });
}

async function resetFailedAttempts(userId) {
  await database.query({
    text: `UPDATE user_totp_secrets SET failed_attempts = 0, last_failed_at = NULL WHERE user_id = $1;`,
    values: [userId],
  });
}

async function reencryptLegacySecret({ userId, storedSecret, plainSecret }) {
  if (String(storedSecret).startsWith(ENVELOPE_PREFIX)) return;

  let encryptedSecret;

  try {
    encryptedSecret = encryptSecret(plainSecret);
  } catch (error) {
    if (error instanceof ServiceError) return;
    throw error;
  }

  await database.query({
    text: `UPDATE user_totp_secrets SET secret = $2 WHERE user_id = $1;`,
    values: [userId, encryptedSecret],
  });
}

async function withTransaction(callback) {
  const transaction = await database.transaction();

  try {
    await transaction.query('BEGIN');
    const result = await callback(transaction);
    await transaction.query('COMMIT');
    return result;
  } catch (error) {
    await transaction.query('ROLLBACK');
    throw error;
  } finally {
    await transaction.release();
  }
}

export default Object.freeze({
  generateSecret,
  buildUri,
  generateCode,
  isValidCode,
  findByUserId,
  isEnabled,
  createSetup,
  enable,
  verify,
  disable,
  getStatus,
  generateRecoveryCodes,
  verifyRecoveryCode,
});

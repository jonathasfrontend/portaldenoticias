import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

import { ServiceError } from 'errors';

const ALGORITHM = 'aes-256-gcm';
const ENVELOPE_VERSION = 'v1';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

function getKey(operation) {
  const encodedKey = process.env.TOTP_ENCRYPTION_KEY;

  if (!encodedKey) {
    throw new ServiceError({
      message: 'Variável de ambiente TOTP_ENCRYPTION_KEY não encontrada.',
      action:
        'Configure a variável de ambiente TOTP_ENCRYPTION_KEY com o valor em base64 de 32 bytes (gere com `openssl rand -base64 32`).',
      errorLocationCode: `INFRA:TOTP_CRYPTO:${operation}:MISSING_KEY`,
    });
  }

  const key = Buffer.from(encodedKey, 'base64');

  if (key.length !== KEY_LENGTH) {
    throw new ServiceError({
      message: 'Variável de ambiente TOTP_ENCRYPTION_KEY inválida.',
      action:
        'Configure a variável de ambiente TOTP_ENCRYPTION_KEY com o valor em base64 de exatamente 32 bytes (gere com `openssl rand -base64 32`).',
      errorLocationCode: `INFRA:TOTP_CRYPTO:${operation}:INVALID_KEY_LENGTH`,
    });
  }

  return key;
}

function encryptSecret(plainSecret) {
  const key = getKey('ENCRYPT_SECRET');
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  const ciphertext = Buffer.concat([cipher.update(String(plainSecret), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [ENVELOPE_VERSION, iv.toString('base64'), authTag.toString('base64'), ciphertext.toString('base64')].join('.');
}

function decryptSecret(value) {
  const stringValue = String(value);

  // Valor legado gravado em claro (base32): mantém o verify funcionando mesmo
  // sem chave configurada. A recifragem preguiçosa acontece no modelo.
  if (!stringValue.startsWith(`${ENVELOPE_VERSION}.`)) {
    return stringValue;
  }

  const key = getKey('DECRYPT_SECRET');
  const parts = stringValue.split('.');

  try {
    if (parts.length !== 4) {
      throw new Error('Envelope malformado.');
    }

    const iv = Buffer.from(parts[1], 'base64');
    const authTag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');

    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error('Envelope malformado.');
    }

    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch (error) {
    throw new ServiceError({
      message: 'Não foi possível decifrar o segredo de autenticação em dois fatores.',
      action: 'Verifique se a variável de ambiente TOTP_ENCRYPTION_KEY não foi alterada e tente novamente.',
      cause: error,
      errorLocationCode: 'INFRA:TOTP_CRYPTO:DECRYPT_SECRET:DECRYPT_FAILED',
    });
  }
}

function normalizeRecoveryCode(code) {
  return String(code).trim().toUpperCase().replace(/-/g, '');
}

function hashRecoveryCode(code) {
  const key = getKey('HASH_RECOVERY_CODE');

  return createHmac('sha256', key).update(normalizeRecoveryCode(code)).digest('hex');
}

export default Object.freeze({
  encryptSecret,
  decryptSecret,
  hashRecoveryCode,
  normalizeRecoveryCode,
});

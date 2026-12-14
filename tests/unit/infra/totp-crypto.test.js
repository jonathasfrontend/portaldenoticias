import { ServiceError } from 'errors';
import totpCrypto from 'infra/totp-crypto.js';

test('cifra e decifra o segredo', () => {
  const encrypted = totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP');
  expect(encrypted.startsWith('v1.')).toBe(true);
  expect(totpCrypto.decryptSecret(encrypted)).toBe('JBSWY3DPEHPK3PXP');
});

test('aceita segredo legado em claro', () => {
  expect(totpCrypto.decryptSecret('JBSWY3DPEHPK3PXP')).toBe('JBSWY3DPEHPK3PXP');
});

test('normaliza e faz HMAC do código de recuperação', () => {
  expect(totpCrypto.normalizeRecoveryCode(' abcd-efgh ')).toBe('ABCDEFGH');
  expect(totpCrypto.hashRecoveryCode('ABCD-EFGH')).toBe(totpCrypto.hashRecoveryCode('abcdefgh'));
  expect(totpCrypto.hashRecoveryCode('ABCD-EFGH')).not.toBe(totpCrypto.hashRecoveryCode('ABCD-EFGI'));
});

describe('chave de cifra ausente', () => {
  let originalKey;

  beforeEach(() => {
    originalKey = process.env.TOTP_ENCRYPTION_KEY;
    delete process.env.TOTP_ENCRYPTION_KEY;
  });

  afterEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = originalKey;
  });

  it('decifra valor legado em claro mesmo sem chave', () => {
    expect(totpCrypto.decryptSecret('JBSWY3DPEHPK3PXP')).toBe('JBSWY3DPEHPK3PXP');
  });

  it('lança ServiceError ao cifrar sem chave', () => {
    expect(() => totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP')).toThrow(ServiceError);

    let error;
    try {
      totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP');
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(ServiceError);
    expect(error.errorLocationCode).toBe('INFRA:TOTP_CRYPTO:ENCRYPT_SECRET:MISSING_KEY');
    expect(error.action).toContain('TOTP_ENCRYPTION_KEY');
  });

  it('lança ServiceError ao decifrar envelope sem chave', () => {
    process.env.TOTP_ENCRYPTION_KEY = originalKey;
    const encrypted = totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP');
    delete process.env.TOTP_ENCRYPTION_KEY;

    let error;
    try {
      totpCrypto.decryptSecret(encrypted);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(ServiceError);
    expect(error.errorLocationCode).toBe('INFRA:TOTP_CRYPTO:DECRYPT_SECRET:MISSING_KEY');
  });

  it('lança ServiceError ao fazer HMAC sem chave', () => {
    expect(() => totpCrypto.hashRecoveryCode('ABCD-EFGH')).toThrow(ServiceError);

    let error;
    try {
      totpCrypto.hashRecoveryCode('ABCD-EFGH');
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(ServiceError);
    expect(error.errorLocationCode).toBe('INFRA:TOTP_CRYPTO:HASH_RECOVERY_CODE:MISSING_KEY');
  });
});

describe('integridade do envelope', () => {
  it('usa IV aleatório a cada cifra', () => {
    expect(totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP')).not.toBe(totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP'));
  });

  it('lança ServiceError quando o ciphertext é adulterado', () => {
    const encrypted = totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP');
    const parts = encrypted.split('.');
    const ciphertext = Buffer.from(parts[3], 'base64');

    ciphertext[0] ^= 0xff;
    parts[3] = ciphertext.toString('base64');

    expect(() => totpCrypto.decryptSecret(parts.join('.'))).toThrow(ServiceError);
  });

  it('lança ServiceError quando a chave não tem 32 bytes', () => {
    const originalKey = process.env.TOTP_ENCRYPTION_KEY;
    process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(16, 7).toString('base64');

    try {
      expect(() => totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP')).toThrow(ServiceError);
    } finally {
      process.env.TOTP_ENCRYPTION_KEY = originalKey;
    }
  });
});

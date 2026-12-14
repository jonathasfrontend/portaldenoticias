import { ConflictError, TooManyRequestsError, UnauthorizedError } from 'errors';
import totpCrypto from 'infra/totp-crypto.js';
import userTotp from 'models/user-totp.js';

const { decryptSecret, encryptSecret, hashRecoveryCode } = totpCrypto;

const mocks = vi.hoisted(() => {
  return {
    query: vi.fn(),
    transaction: vi.fn(),
    release: vi.fn(),
  };
});

vi.mock('infra/database.js', () => {
  return {
    default: {
      query: mocks.query,
      transaction: mocks.transaction,
    },
  };
});

const RECOVERY_CODE_PATTERN = /^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/;
const RECOVERY_CODE_HASH_PATTERN = /^[a-f0-9]{64}$/;

function getSql(query) {
  return typeof query === 'string' ? query : query.text;
}

function handleQueries(routes) {
  mocks.query.mockImplementation((query) => {
    const sql = getSql(query);

    for (const [fragment, result] of routes) {
      if (sql.includes(fragment)) {
        return typeof result === 'function' ? result(query, sql) : result;
      }
    }

    throw new Error(`Consulta não mockada: ${sql}`);
  });
}

function getQueries(fragment) {
  return mocks.query.mock.calls.map(([query]) => query).filter((query) => getSql(query).includes(fragment));
}

function getSqlCalls() {
  return mocks.query.mock.calls.map(([query]) => getSql(query));
}

function generateWrongCode(validCode) {
  const anotherSecret = userTotp.generateSecret();
  let wrongCode = userTotp.generateCode({ secret: anotherSecret });

  while (wrongCode === validCode) {
    wrongCode = userTotp.generateCode({ secret: anotherSecret });
  }

  return wrongCode;
}

function buildEnabledRecord({ secret, failedAttempts = 0, lastFailedAt = null } = {}) {
  return {
    user_id: 'user-id',
    secret: encryptSecret(secret),
    enabled_at: new Date('2026-12-14T00:00:00.000Z'),
    failed_attempts: failedAttempts,
    last_failed_at: lastFailedAt,
  };
}

describe('user-totp', () => {
  beforeEach(() => {
    mocks.query.mockReset();
    mocks.transaction.mockReset();
    mocks.release.mockReset();
    mocks.transaction.mockImplementation(() => ({ query: mocks.query, release: mocks.release }));
  });

  describe('generateSecret', () => {
    it('deve gerar um segredo em base32', () => {
      const secret = userTotp.generateSecret();

      expect(secret).toMatch(/^[A-Z2-7]+$/);
      expect(secret.length).toBeGreaterThanOrEqual(32);
    });

    it('deve gerar um segredo diferente a cada chamada', () => {
      const firstSecret = userTotp.generateSecret();
      const secondSecret = userTotp.generateSecret();

      expect(firstSecret).not.toBe(secondSecret);
    });
  });

  describe('buildUri', () => {
    it('deve montar a URI otpauth com issuer e usuário', () => {
      const secret = userTotp.generateSecret();
      const uri = userTotp.buildUri({ secret, username: 'jonathas' });

      expect(uri.startsWith('otpauth://totp/')).toBe(true);
      expect(uri).toContain('issuer=TabNews');
      expect(uri).toContain('jonathas');
      expect(uri).toContain(`secret=${secret}`);
    });
  });

  describe('isValidCode', () => {
    it('deve aceitar o código atual do aplicativo autenticador', () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      expect(userTotp.isValidCode({ secret, code })).toBe(true);
    });

    it('deve rejeitar o código gerado por outro segredo', () => {
      const secret = userTotp.generateSecret();
      const anotherSecret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret: anotherSecret });

      expect(userTotp.isValidCode({ secret, code })).toBe(false);
    });

    it('deve rejeitar código com formato inválido', () => {
      const secret = userTotp.generateSecret();

      expect(userTotp.isValidCode({ secret, code: '12345' })).toBe(false);
      expect(userTotp.isValidCode({ secret, code: 'abcdef' })).toBe(false);
    });
  });

  describe('findByUserId', () => {
    it('deve retornar a linha do usuário', async () => {
      const record = { user_id: 'user-id-find', secret: 'v1.iv.tag.ciphertext', enabled_at: new Date() };
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [record] }]]);

      await expect(userTotp.findByUserId('user-id-find')).resolves.toStrictEqual(record);
    });
  });

  describe('isEnabled', () => {
    it('deve retornar true quando existe segredo habilitado', async () => {
      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          { rows: [{ user_id: 'user-id-enabled', enabled_at: new Date() }] },
        ],
      ]);

      await expect(userTotp.isEnabled('user-id-enabled')).resolves.toBe(true);
    });

    it('deve retornar false quando não existe segredo ou não está habilitado', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }]]);

      await expect(userTotp.isEnabled('user-id-without-secret')).resolves.toBe(false);
    });
  });

  describe('createSetup', () => {
    it('deve gravar segredo cifrado (v1.) com enabled_at NULL e devolver o segredo em claro uma vez', async () => {
      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }],
        ['INSERT INTO user_totp_secrets', (query) => ({ rows: [{ user_id: query.values[0] }] })],
      ]);

      const result = await userTotp.createSetup({ userId: 'user-id-setup', username: 'jonathas' });

      expect(result.secret).toMatch(/^[A-Z2-7]+$/);
      expect(result.uri).toContain('otpauth://totp/');
      expect(result.uri).toContain(`secret=${result.secret}`);

      const [upsert] = getQueries('INSERT INTO user_totp_secrets');

      expect(upsert.values[0]).toBe('user-id-setup');
      expect(upsert.values[1]).toMatch(/^v1\./);
      expect(decryptSecret(upsert.values[1])).toBe(result.secret);
      expect(upsert.text).toContain('enabled_at = NULL');
      expect(upsert.text).toContain('WHERE user_totp_secrets.enabled_at IS NULL');
      expect(upsert.text).toContain('failed_attempts = 0');
      expect(upsert.values).not.toContain(result.secret);
    });

    it('deve rejeitar com ConflictError quando o 2FA já está habilitado', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ enabled_at: new Date() }] }]]);

      await expect(
        userTotp.createSetup({ userId: 'user-id-setup-enabled', username: 'jonathas' }),
      ).rejects.toMatchObject({
        statusCode: 409,
        errorLocationCode: 'MODEL:USER_TOTP:CREATE_SETUP:ALREADY_ENABLED',
      });

      expect(getQueries('INSERT INTO user_totp_secrets')).toHaveLength(0);
    });

    it('deve rejeitar com ConflictError quando o upsert não encontra linha pendente', async () => {
      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ enabled_at: null }] }],
        ['INSERT INTO user_totp_secrets', { rows: [] }],
      ]);

      await expect(userTotp.createSetup({ userId: 'user-id-setup-race', username: 'jonathas' })).rejects.toThrow(
        ConflictError,
      );
    });
  });

  describe('enable', () => {
    it('deve ativar, zerar tentativas, apagar códigos antigos e gravar 8 novos em uma transação', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const enabledAt = new Date('2026-12-14T12:00:00.000Z');

      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          {
            rows: [
              {
                user_id: 'user-id-enable',
                secret: encryptSecret(secret),
                enabled_at: null,
                failed_attempts: 2,
                last_failed_at: new Date(),
              },
            ],
          },
        ],
        ['SET enabled_at = now(), failed_attempts = 0', { rows: [{ enabled_at: enabledAt }] }],
        ['DELETE FROM user_totp_recovery_codes', { rows: [] }],
        ['INSERT INTO user_totp_recovery_codes', { rows: [] }],
        ['BEGIN', { rows: [] }],
        ['COMMIT', { rows: [] }],
      ]);

      const result = await userTotp.enable({ userId: 'user-id-enable', code });

      expect(result.enabledAt).toStrictEqual(enabledAt);
      expect(result.recoveryCodes).toHaveLength(8);
      expect(new Set(result.recoveryCodes).size).toBe(8);
      result.recoveryCodes.forEach((recoveryCode) => expect(recoveryCode).toMatch(RECOVERY_CODE_PATTERN));

      const insertQueries = getQueries('INSERT INTO user_totp_recovery_codes');

      expect(insertQueries).toHaveLength(8);
      insertQueries.forEach((query, index) => {
        expect(query.values[0]).toBe('user-id-enable');
        expect(query.values[1]).toMatch(RECOVERY_CODE_HASH_PATTERN);
        expect(query.values[1]).toBe(hashRecoveryCode(result.recoveryCodes[index]));
      });

      const sqlCalls = getSqlCalls();
      const beginIndex = sqlCalls.indexOf('BEGIN');
      const deleteIndex = sqlCalls.findIndex((sql) => sql.includes('DELETE FROM user_totp_recovery_codes'));
      const firstInsertIndex = sqlCalls.findIndex((sql) => sql.includes('INSERT INTO user_totp_recovery_codes'));
      const lastInsertIndex = sqlCalls.findLastIndex((sql) => sql.includes('INSERT INTO user_totp_recovery_codes'));
      const commitIndex = sqlCalls.indexOf('COMMIT');

      expect(beginIndex).toBeGreaterThan(-1);
      expect(beginIndex).toBeLessThan(deleteIndex);
      expect(deleteIndex).toBeLessThan(firstInsertIndex);
      expect(commitIndex).toBeGreaterThan(lastInsertIndex);
      expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('deve rejeitar com UnauthorizedError um código inválido sem abrir transação', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ secret: encryptSecret(secret), enabled_at: null }] }],
      ]);

      await expect(userTotp.enable({ userId: 'user-id-enable-invalid', code: wrongCode })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:ENABLE:INVALID_CODE',
      });

      expect(getQueries('BEGIN')).toHaveLength(0);
      expect(getQueries('failed_attempts = CASE')).toHaveLength(0);
    });

    it('não deve aplicar rate limit na validação do enable', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          {
            rows: [
              {
                secret: encryptSecret(secret),
                enabled_at: null,
                failed_attempts: 3,
                last_failed_at: new Date(),
              },
            ],
          },
        ],
      ]);

      await expect(userTotp.enable({ userId: 'user-id-enable-rate-limit', code: wrongCode })).rejects.toThrow(
        UnauthorizedError,
      );

      expect(getQueries('failed_attempts = CASE')).toHaveLength(0);
    });

    it('deve rejeitar com ConflictError NOT_SET_UP quando não existe linha pendente', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }]]);

      await expect(userTotp.enable({ userId: 'user-id-enable-not-set-up', code: '123456' })).rejects.toMatchObject({
        statusCode: 409,
        errorLocationCode: 'MODEL:USER_TOTP:ENABLE:NOT_SET_UP',
      });
    });

    it('deve rejeitar com ConflictError ALREADY_ENABLED quando o 2FA já está ativado', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ enabled_at: new Date() }] }]]);

      await expect(userTotp.enable({ userId: 'user-id-enable-already', code: '123456' })).rejects.toMatchObject({
        statusCode: 409,
        errorLocationCode: 'MODEL:USER_TOTP:ENABLE:ALREADY_ENABLED',
      });
    });
  });

  describe('verify', () => {
    it('deve validar o código TOTP, zerar as tentativas e não recifrar segredo v1.', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          { rows: [buildEnabledRecord({ secret, failedAttempts: 2, lastFailedAt: new Date() })] },
        ],
        ['failed_attempts = 0', { rows: [] }],
      ]);

      await expect(userTotp.verify({ userId: 'user-id-verify', code })).resolves.toBe(true);

      expect(getQueries('failed_attempts = 0')).toHaveLength(1);
      expect(getQueries('SET secret = $2')).toHaveLength(0);
    });

    it('deve recifrar preguiçosamente um segredo legado após verificação bem-sucedida', async () => {
      const legacySecret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret: legacySecret });

      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          { rows: [{ secret: legacySecret, enabled_at: new Date(), failed_attempts: 0, last_failed_at: null }] },
        ],
        ['failed_attempts = 0', { rows: [] }],
        ['SET secret = $2', { rows: [] }],
      ]);

      await expect(userTotp.verify({ userId: 'user-id-verify-legacy', code })).resolves.toBe(true);

      const [reencrypt] = getQueries('SET secret = $2');

      expect(reencrypt.values[0]).toBe('user-id-verify-legacy');
      expect(reencrypt.values[1]).toMatch(/^v1\./);
      expect(decryptSecret(reencrypt.values[1])).toBe(legacySecret);
    });

    it('deve continuar validando segredo legado quando a chave de cifra não está disponível', async () => {
      const legacySecret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret: legacySecret });
      const previousKey = process.env.TOTP_ENCRYPTION_KEY;

      delete process.env.TOTP_ENCRYPTION_KEY;

      try {
        handleQueries([
          [
            'FROM user_totp_secrets WHERE user_id = $1',
            { rows: [{ secret: legacySecret, enabled_at: new Date(), failed_attempts: 0, last_failed_at: null }] },
          ],
          ['failed_attempts = 0', { rows: [] }],
        ]);

        await expect(userTotp.verify({ userId: 'user-id-verify-legacy-no-key', code })).resolves.toBe(true);

        expect(getQueries('SET secret = $2')).toHaveLength(0);
      } finally {
        process.env.TOTP_ENCRYPTION_KEY = previousKey;
      }
    });

    it('deve validar código de recuperação e consumi-lo uma única vez', async () => {
      const secret = userTotp.generateSecret();
      const recoveryCode = 'abcd-efgh';
      let consumeCount = 0;

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        [
          'UPDATE user_totp_recovery_codes',
          () => {
            consumeCount += 1;
            return { rows: consumeCount === 1 ? [{ id: 'recovery-code-id' }] : [] };
          },
        ],
        ['failed_attempts = 0', { rows: [] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(userTotp.verify({ userId: 'user-id-verify-recovery', code: recoveryCode })).resolves.toBe(true);
      await expect(userTotp.verify({ userId: 'user-id-verify-recovery', code: recoveryCode })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:VERIFY:INVALID_CODE',
      });

      const consumeQueries = getQueries('UPDATE user_totp_recovery_codes');

      expect(consumeQueries).toHaveLength(2);
      expect(consumeQueries[0].values[1]).toBe(hashRecoveryCode('ABCD-EFGH'));
      expect(getQueries('failed_attempts = 0')).toHaveLength(1);
      expect(getQueries('failed_attempts = CASE')).toHaveLength(1);
    });

    it('deve rejeitar código de recuperação inválido e registrar a falha', async () => {
      const secret = userTotp.generateSecret();

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        ['UPDATE user_totp_recovery_codes', { rows: [] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(userTotp.verify({ userId: 'user-id-verify-recovery-invalid', code: 'ZZZZ-ZZZZ' })).rejects.toThrow(
        UnauthorizedError,
      );

      expect(getQueries('failed_attempts = CASE')).toHaveLength(1);
    });

    it('deve bloquear com TooManyRequestsError depois de 3 falhas dentro da janela de 5 minutos', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);
      let failedAttempts = 0;
      let lastFailedAt = null;

      mocks.query.mockImplementation((query) => {
        const sql = getSql(query);

        if (sql.includes('FROM user_totp_secrets WHERE user_id = $1')) {
          return {
            rows: [
              {
                user_id: 'user-id-lockout',
                secret: encryptSecret(secret),
                enabled_at: new Date(),
                failed_attempts: failedAttempts,
                last_failed_at: lastFailedAt,
              },
            ],
          };
        }

        if (sql.includes('failed_attempts = CASE')) {
          failedAttempts += 1;
          lastFailedAt = new Date();
          return { rows: [{ failed_attempts: failedAttempts }] };
        }

        if (sql.includes('failed_attempts = 0')) {
          failedAttempts = 0;
          lastFailedAt = null;
          return { rows: [] };
        }

        throw new Error(`Consulta não mockada: ${sql}`);
      });

      for (let attempt = 1; attempt <= 3; attempt++) {
        await expect(userTotp.verify({ userId: 'user-id-lockout', code: wrongCode })).rejects.toThrow(
          UnauthorizedError,
        );
      }

      const callCountBeforeBlock = mocks.query.mock.calls.length;

      await expect(userTotp.verify({ userId: 'user-id-lockout', code: wrongCode })).rejects.toThrow(
        TooManyRequestsError,
      );

      expect(mocks.query.mock.calls.length).toBe(callCountBeforeBlock + 1);
      expect(failedAttempts).toBe(3);

      await expect(userTotp.verify({ userId: 'user-id-lockout', code })).rejects.toThrow(TooManyRequestsError);
    });

    it('deve permitir nova tentativa quando a janela de falhas expirou', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);
      let failedAttempts = 3;
      let lastFailedAt = new Date(Date.now() - 6 * 60 * 1000);

      mocks.query.mockImplementation((query) => {
        const sql = getSql(query);

        if (sql.includes('FROM user_totp_secrets WHERE user_id = $1')) {
          return {
            rows: [
              {
                user_id: 'user-id-window-expired',
                secret: encryptSecret(secret),
                enabled_at: new Date(),
                failed_attempts: failedAttempts,
                last_failed_at: lastFailedAt,
              },
            ],
          };
        }

        if (sql.includes('failed_attempts = CASE')) {
          const now = new Date();
          const windowExpired = !lastFailedAt || lastFailedAt < new Date(now.getTime() - 5 * 60 * 1000);
          failedAttempts = windowExpired ? 1 : failedAttempts + 1;
          lastFailedAt = now;
          return { rows: [{ failed_attempts: failedAttempts }] };
        }

        if (sql.includes('failed_attempts = 0')) {
          failedAttempts = 0;
          lastFailedAt = null;
          return { rows: [] };
        }

        throw new Error(`Consulta não mockada: ${sql}`);
      });

      await expect(userTotp.verify({ userId: 'user-id-window-expired', code: wrongCode })).rejects.toThrow(
        UnauthorizedError,
      );

      expect(failedAttempts).toBe(1);

      await expect(userTotp.verify({ userId: 'user-id-window-expired', code })).resolves.toBe(true);

      expect(failedAttempts).toBe(0);
    });

    it('deve rejeitar quando não existe linha de 2FA', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }]]);

      await expect(userTotp.verify({ userId: 'user-id-verify-not-enabled', code: '123456' })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:VERIFY:NOT_ENABLED',
      });
    });

    it('deve rejeitar quando a linha existe mas não está habilitada', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ enabled_at: null }] }]]);

      await expect(userTotp.verify({ userId: 'user-id-verify-pending', code: '123456' })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:VERIFY:NOT_ENABLED',
      });
    });

    it('deve ignorar o parâmetro secret extra e validar contra o segredo do banco', async () => {
      const storedSecret = userTotp.generateSecret();
      let anotherSecret = userTotp.generateSecret();
      let codeFromAnotherSecret = userTotp.generateCode({ secret: anotherSecret });

      while (userTotp.isValidCode({ secret: storedSecret, code: codeFromAnotherSecret })) {
        anotherSecret = userTotp.generateSecret();
        codeFromAnotherSecret = userTotp.generateCode({ secret: anotherSecret });
      }

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret: storedSecret })] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(
        userTotp.verify({ userId: 'user-id-verify-extra-secret', code: codeFromAnotherSecret, secret: anotherSecret }),
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('verifyRecoveryCode', () => {
    it('deve consumir o código de recuperação uma única vez', async () => {
      const secret = userTotp.generateSecret();
      let consumed = false;

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        [
          'UPDATE user_totp_recovery_codes',
          () => {
            if (consumed) return { rows: [] };
            consumed = true;
            return { rows: [{ id: 'recovery-code-id' }] };
          },
        ],
        ['failed_attempts = 0', { rows: [] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(userTotp.verifyRecoveryCode({ userId: 'user-id-recovery-code', code: 'ABCD-EFGH' })).resolves.toBe(
        true,
      );
      await expect(userTotp.verifyRecoveryCode({ userId: 'user-id-recovery-code', code: 'ABCD-EFGH' })).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('deve registrar falha e rejeitar código de recuperação inválido', async () => {
      const secret = userTotp.generateSecret();

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        ['UPDATE user_totp_recovery_codes', { rows: [] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(
        userTotp.verifyRecoveryCode({ userId: 'user-id-recovery-invalid', code: 'ABCD-EFGH' }),
      ).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:VERIFY_RECOVERY_CODE:INVALID_CODE',
      });

      expect(getQueries('failed_attempts = CASE')).toHaveLength(1);
    });

    it('deve aplicar o rate limit compartilhado antes de consumir o código', async () => {
      const secret = userTotp.generateSecret();

      handleQueries([
        [
          'FROM user_totp_secrets WHERE user_id = $1',
          { rows: [buildEnabledRecord({ secret, failedAttempts: 3, lastFailedAt: new Date() })] },
        ],
      ]);

      await expect(
        userTotp.verifyRecoveryCode({ userId: 'user-id-recovery-lockout', code: 'ABCD-EFGH' }),
      ).rejects.toThrow(TooManyRequestsError);

      expect(getQueries('UPDATE user_totp_recovery_codes')).toHaveLength(0);
      expect(getQueries('failed_attempts = CASE')).toHaveLength(0);
    });

    it('deve rejeitar quando o 2FA não está habilitado', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }]]);

      await expect(
        userTotp.verifyRecoveryCode({ userId: 'user-id-recovery-not-enabled', code: 'ABCD-EFGH' }),
      ).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:VERIFY_RECOVERY_CODE:NOT_ENABLED',
      });
    });
  });

  describe('generateRecoveryCodes', () => {
    it('deve apagar o conjunto antigo e gravar 8 novos códigos dentro de uma transação', async () => {
      handleQueries([
        ['BEGIN', { rows: [] }],
        ['DELETE FROM user_totp_recovery_codes', { rows: [] }],
        ['INSERT INTO user_totp_recovery_codes', { rows: [] }],
        ['COMMIT', { rows: [] }],
      ]);

      const recoveryCodes = await userTotp.generateRecoveryCodes({ userId: 'user-id-generate-codes' });

      expect(recoveryCodes).toHaveLength(8);
      expect(new Set(recoveryCodes).size).toBe(8);
      recoveryCodes.forEach((recoveryCode) => expect(recoveryCode).toMatch(RECOVERY_CODE_PATTERN));

      const insertQueries = getQueries('INSERT INTO user_totp_recovery_codes');

      expect(insertQueries).toHaveLength(8);
      insertQueries.forEach((query, index) => {
        expect(query.values[0]).toBe('user-id-generate-codes');
        expect(query.values[1]).toMatch(RECOVERY_CODE_HASH_PATTERN);
        expect(query.values[1]).toBe(hashRecoveryCode(recoveryCodes[index]));
      });

      const sqlCalls = getSqlCalls();
      const beginIndex = sqlCalls.indexOf('BEGIN');
      const deleteIndex = sqlCalls.findIndex((sql) => sql.includes('DELETE FROM user_totp_recovery_codes'));
      const firstInsertIndex = sqlCalls.findIndex((sql) => sql.includes('INSERT INTO user_totp_recovery_codes'));
      const lastInsertIndex = sqlCalls.findLastIndex((sql) => sql.includes('INSERT INTO user_totp_recovery_codes'));
      const commitIndex = sqlCalls.indexOf('COMMIT');

      expect(beginIndex).toBeLessThan(deleteIndex);
      expect(deleteIndex).toBeLessThan(firstInsertIndex);
      expect(commitIndex).toBeGreaterThan(lastInsertIndex);
      expect(mocks.release).toHaveBeenCalledTimes(1);
    });
  });

  describe('disable', () => {
    it('deve apagar o segredo e os códigos de recuperação em uma transação', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        ['BEGIN', { rows: [] }],
        ['DELETE FROM user_totp_secrets', { rows: [] }],
        ['DELETE FROM user_totp_recovery_codes', { rows: [] }],
        ['COMMIT', { rows: [] }],
      ]);

      await userTotp.disable({ userId: 'user-id-disable', code });

      const sqlCalls = getSqlCalls();
      const beginIndex = sqlCalls.indexOf('BEGIN');
      const deleteSecretIndex = sqlCalls.findIndex((sql) => sql.includes('DELETE FROM user_totp_secrets'));
      const deleteRecoveryIndex = sqlCalls.findIndex((sql) => sql.includes('DELETE FROM user_totp_recovery_codes'));
      const commitIndex = sqlCalls.indexOf('COMMIT');

      expect(beginIndex).toBeGreaterThan(-1);
      expect(beginIndex).toBeLessThan(deleteSecretIndex);
      expect(deleteSecretIndex).toBeLessThan(deleteRecoveryIndex);
      expect(commitIndex).toBeGreaterThan(deleteRecoveryIndex);
      expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('deve aceitar código de recuperação válido no disable', async () => {
      const secret = userTotp.generateSecret();

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        ['UPDATE user_totp_recovery_codes', { rows: [{ id: 'recovery-code-id' }] }],
        ['BEGIN', { rows: [] }],
        ['DELETE FROM user_totp_secrets', { rows: [] }],
        ['DELETE FROM user_totp_recovery_codes', { rows: [] }],
        ['COMMIT', { rows: [] }],
      ]);

      await userTotp.disable({ userId: 'user-id-disable-recovery', code: 'ABCD-EFGH' });

      expect(getQueries('UPDATE user_totp_recovery_codes')).toHaveLength(1);
      expect(getQueries('DELETE FROM user_totp_secrets')).toHaveLength(1);
      expect(getQueries('DELETE FROM user_totp_recovery_codes')).toHaveLength(1);
    });

    it('deve manter os dados e registrar falha quando o código é inválido', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [buildEnabledRecord({ secret })] }],
        ['failed_attempts = CASE', { rows: [{ failed_attempts: 1 }] }],
      ]);

      await expect(userTotp.disable({ userId: 'user-id-disable-invalid', code: wrongCode })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:DISABLE:INVALID_CODE',
      });

      expect(getQueries('failed_attempts = CASE')).toHaveLength(1);
      expect(getQueries('DELETE FROM user_totp_secrets')).toHaveLength(0);
      expect(getQueries('BEGIN')).toHaveLength(0);
    });

    it('deve rejeitar quando o 2FA não está habilitado', async () => {
      handleQueries([['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }]]);

      await expect(userTotp.disable({ userId: 'user-id-disable-not-enabled', code: '123456' })).rejects.toMatchObject({
        statusCode: 401,
        errorLocationCode: 'MODEL:USER_TOTP:DISABLE:NOT_ENABLED',
      });
    });
  });

  describe('getStatus', () => {
    it('deve retornar habilitado e a contagem de códigos de recuperação não usados', async () => {
      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [{ enabled_at: new Date() }] }],
        ['SELECT COUNT(*) FROM user_totp_recovery_codes', { rows: [{ count: '5' }] }],
      ]);

      await expect(userTotp.getStatus({ userId: 'user-id-status' })).resolves.toStrictEqual({
        enabled: true,
        recoveryCodesRemaining: 5,
      });
    });

    it('deve retornar desabilitado e zero códigos quando não existe linha', async () => {
      handleQueries([
        ['FROM user_totp_secrets WHERE user_id = $1', { rows: [] }],
        ['SELECT COUNT(*) FROM user_totp_recovery_codes', { rows: [{ count: '0' }] }],
      ]);

      await expect(userTotp.getStatus({ userId: 'user-id-status-disabled' })).resolves.toStrictEqual({
        enabled: false,
        recoveryCodesRemaining: 0,
      });
    });
  });
});

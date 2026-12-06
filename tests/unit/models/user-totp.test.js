import { ConflictError, TooManyRequestsError, UnauthorizedError } from 'errors';
import userTotp from 'models/user-totp.js';

const mocks = vi.hoisted(() => {
  return {
    query: vi.fn(),
  };
});

vi.mock('infra/database.js', () => {
  return {
    default: {
      query: mocks.query,
    },
  };
});

function generateWrongCode(validCode) {
  const anotherSecret = userTotp.generateSecret();
  let wrongCode = userTotp.generateCode({ secret: anotherSecret });

  while (wrongCode === validCode) {
    wrongCode = userTotp.generateCode({ secret: anotherSecret });
  }

  return wrongCode;
}

describe('user-totp', () => {
  beforeEach(() => {
    mocks.query.mockReset();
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

  describe('enable', () => {
    it('deve ativar o 2FA, gravar o segredo e devolver a URI otpauth', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const enabledAt = new Date('2026-12-05T00:00:00.000Z');

      mocks.query.mockResolvedValueOnce({ rows: [{ enabled_at: enabledAt }] });

      const result = await userTotp.enable({
        userId: 'user-id-enable',
        secret,
        code,
        username: 'jonathas',
      });

      expect(result.uri).toContain('otpauth://totp/');
      expect(result.enabledAt).toStrictEqual(enabledAt);
      expect(mocks.query).toHaveBeenCalledTimes(1);
      expect(mocks.query).toHaveBeenCalledWith(
        expect.objectContaining({
          values: ['user-id-enable', secret],
        }),
      );
    });

    it('deve rejeitar código inválido sem gravar nada no banco', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      await expect(
        userTotp.enable({ userId: 'user-id-enable-invalid', secret, code: wrongCode, username: 'jonathas' }),
      ).rejects.toThrow(UnauthorizedError);

      expect(mocks.query).not.toHaveBeenCalled();
    });

    it('não deve trocar o segredo quando o 2FA já está ativado', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      mocks.query.mockResolvedValueOnce({ rows: [] });

      const promise = userTotp.enable({
        userId: 'user-id-enable-already-active',
        secret,
        code,
        username: 'jonathas',
      });

      await expect(promise).rejects.toThrow(ConflictError);
      await expect(promise).rejects.toMatchObject({ statusCode: 409 });

      expect(mocks.query).toHaveBeenCalledTimes(1);
    });
  });

  describe('isEnabled', () => {
    it('deve retornar true quando existe segredo habilitado', async () => {
      mocks.query.mockResolvedValueOnce({ rows: [{ user_id: 'user-id-enabled', enabled_at: new Date() }] });

      await expect(userTotp.isEnabled('user-id-enabled')).resolves.toBe(true);
    });

    it('deve retornar false quando não existe segredo ou não está habilitado', async () => {
      mocks.query.mockResolvedValueOnce({ rows: [] });

      await expect(userTotp.isEnabled('user-id-without-secret')).resolves.toBe(false);
    });
  });

  describe('verify', () => {
    it('deve validar o código quando o 2FA está ativo', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      mocks.query.mockResolvedValueOnce({
        rows: [{ user_id: 'user-id-verify', secret, enabled_at: new Date() }],
      });

      await expect(userTotp.verify({ userId: 'user-id-verify', code })).resolves.toBe(true);
    });

    it('deve rejeitar código inválido', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      mocks.query.mockResolvedValueOnce({
        rows: [{ user_id: 'user-id-verify-invalid', secret, enabled_at: new Date() }],
      });

      await expect(userTotp.verify({ userId: 'user-id-verify-invalid', code: wrongCode })).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('deve rejeitar quando o 2FA não está ativado', async () => {
      mocks.query.mockResolvedValueOnce({ rows: [] });

      await expect(userTotp.verify({ userId: 'user-id-verify-not-enabled', code: '123456' })).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('deve bloquear com 429 depois de 3 tentativas inválidas', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      mocks.query.mockResolvedValue({
        rows: [{ user_id: 'user-id-lockout', secret, enabled_at: new Date() }],
      });

      for (let attempt = 1; attempt <= 3; attempt++) {
        await expect(userTotp.verify({ userId: 'user-id-lockout', code: wrongCode })).rejects.toThrow(
          UnauthorizedError,
        );
      }

      await expect(userTotp.verify({ userId: 'user-id-lockout', code: wrongCode })).rejects.toThrow(
        TooManyRequestsError,
      );
    });

    it('não deve aceitar código correto depois de exceder o limite de tentativas', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      mocks.query.mockResolvedValue({
        rows: [{ user_id: 'user-id-lockout-correct', secret, enabled_at: new Date() }],
      });

      for (let attempt = 1; attempt <= 3; attempt++) {
        await expect(userTotp.verify({ userId: 'user-id-lockout-correct', code: wrongCode })).rejects.toThrow(
          UnauthorizedError,
        );
      }

      await expect(userTotp.verify({ userId: 'user-id-lockout-correct', code })).rejects.toThrow(TooManyRequestsError);
    });
  });

  describe('disable', () => {
    it('deve apagar o segredo quando o código é válido', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });

      mocks.query.mockResolvedValueOnce({
        rows: [{ user_id: 'user-id-disable', secret, enabled_at: new Date() }],
      });
      mocks.query.mockResolvedValueOnce({ rows: [] });

      await userTotp.disable({ userId: 'user-id-disable', code });

      expect(mocks.query).toHaveBeenCalledTimes(2);
      expect(mocks.query.mock.calls[1][0].text).toContain('DELETE FROM user_totp_secrets');
    });

    it('deve manter o segredo quando o código é inválido', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      mocks.query.mockResolvedValueOnce({
        rows: [{ user_id: 'user-id-disable-invalid', secret, enabled_at: new Date() }],
      });

      await expect(userTotp.disable({ userId: 'user-id-disable-invalid', code: wrongCode })).rejects.toThrow(
        UnauthorizedError,
      );

      expect(mocks.query).toHaveBeenCalledTimes(1);
    });

    it('deve rejeitar quando o 2FA não está ativado', async () => {
      mocks.query.mockResolvedValueOnce({ rows: [] });

      await expect(userTotp.disable({ userId: 'user-id-disable-not-enabled', code: '123456' })).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('não deve aceitar código correto depois de exceder o limite de tentativas', async () => {
      const secret = userTotp.generateSecret();
      const code = userTotp.generateCode({ secret });
      const wrongCode = generateWrongCode(code);

      mocks.query.mockResolvedValue({
        rows: [{ user_id: 'user-id-disable-lockout', secret, enabled_at: new Date() }],
      });

      for (let attempt = 1; attempt <= 3; attempt++) {
        await expect(userTotp.disable({ userId: 'user-id-disable-lockout', code: wrongCode })).rejects.toThrow(
          UnauthorizedError,
        );
      }

      await expect(userTotp.disable({ userId: 'user-id-disable-lockout', code })).rejects.toThrow(TooManyRequestsError);
    });
  });
});

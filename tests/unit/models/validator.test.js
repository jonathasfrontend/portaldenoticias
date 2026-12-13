import { ValidationError } from 'errors';
import validator from 'models/validator.js';

describe('validator - TOTP', () => {
  describe('code', () => {
    it('deve aceitar um código de 6 dígitos', () => {
      const cleanValues = validator({ code: '123456' }, { code: 'required' });

      expect(cleanValues.code).toBe('123456');
    });

    it('deve rejeitar código com menos de 6 dígitos', () => {
      expect(() => validator({ code: '12345' }, { code: 'required' })).toThrow(/6 dígitos/);
    });

    it('deve rejeitar código com mais de 6 dígitos', () => {
      expect(() => validator({ code: '1234567' }, { code: 'required' })).toThrow(/6 dígitos/);
    });

    it('deve rejeitar código com letras', () => {
      expect(() => validator({ code: 'abcdef' }, { code: 'required' })).toThrow(/6 dígitos/);
    });

    it('deve rejeitar código que não seja string', () => {
      expect(() => validator({ code: 123456 }, { code: 'required' })).toThrow(/tipo String/);
    });

    it('deve aceitar código ausente quando ele é opcional', () => {
      const cleanValues = validator({ email: 'user@example.com' }, { email: 'required', code: 'optional' });

      expect(cleanValues.code).toBeUndefined();
      expect(cleanValues.email).toBe('user@example.com');
    });
  });

  describe('secret', () => {
    it('deve aceitar um segredo base32', () => {
      const cleanValues = validator({ secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }, { secret: 'required' });

      expect(cleanValues.secret).toBe('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    });

    it('deve normalizar o segredo para maiúsculas', () => {
      const cleanValues = validator({ secret: 'jbswy3dpehpk3pxpjbswy3dpehpk3pxp' }, { secret: 'required' });

      expect(cleanValues.secret).toBe('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    });

    it('deve rejeitar segredo fraco demais', () => {
      expect(() => validator({ secret: 'JBSWY3DP' }, { secret: 'required' })).toThrow(/base32/);
    });

    it('deve rejeitar segredo com caracteres fora do base32', () => {
      expect(() => validator({ secret: 'JBSWY3DP1890EHPK3PXPJBSWY3DPEHPK3PXP' }, { secret: 'required' })).toThrow(
        /base32/,
      );
    });
  });
});

describe('validator - provider', () => {
  test('provider fora da lista suportada é rejeitado', () => {
    expect(() => validator({ provider: 'paypal' }, { provider: 'optional' })).toThrow(ValidationError);
  });

  test('provider dev é aceito', () => {
    expect(validator({ provider: 'dev' }, { provider: 'optional' }).provider).toBe('dev');
  });

  test('webhook com provider desconhecido é rejeitado', () => {
    expect(() =>
      validator(
        {
          billing_webhook: {
            event_type: 'subscription.paid',
            provider: 'paypal',
            provider_ref: 'ref-1',
            user_id: '00000000-0000-4000-8000-000000000000',
            plan: 'monthly',
          },
        },
        { billing_webhook: 'required' },
      ),
    ).toThrow(ValidationError);
  });
});

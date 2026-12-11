import { ValidationError } from 'errors';
import turnstile from 'models/turnstile.js';

// SEC-002: com `TURNSTILE_SECRET_KEY` presente, o token é obrigatório e
// verificado via siteverify; sem a chave (dev), a verificação é pulada.
describe('models/turnstile — verify', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  test('sem TURNSTILE_SECRET_KEY, pula a verificação', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');

    const result = await turnstile.verify({ turnstile_token: 'qualquer' });

    expect(result).toStrictEqual({ skipped: true });
  });

  test('com secret e sem token, lança ValidationError', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'segredo');

    await expect(turnstile.verify({})).rejects.toThrow(ValidationError);
  });

  test('siteverify com sucesso', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'segredo');
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      }),
    );

    const result = await turnstile.verify({ turnstile_token: 'token-ok', remoteip: '127.0.0.1' });

    expect(result).toStrictEqual({ skipped: false, success: true });

    const [, options] = fetchSpy.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(String(options.body)).toContain('secret=segredo');
    expect(String(options.body)).toContain('response=token-ok');
    expect(String(options.body)).toContain('remoteip=127.0.0.1');
  });

  test('siteverify com desafio inválido lança ValidationError', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'segredo');
    vi.spyOn(global, 'fetch').mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: false, 'error-codes': ['invalid-input-response'] }),
      }),
    );

    await expect(turnstile.verify({ turnstile_token: 'token-ruim' })).rejects.toThrow(ValidationError);
  });

  test('indisponibilidade do siteverify lança ValidationError tratável', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'segredo');
    vi.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('boom')));

    await expect(turnstile.verify({ turnstile_token: 'token-ok' })).rejects.toThrow(/não foi possível verificar/i);
  });
});

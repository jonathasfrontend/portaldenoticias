import attemptLimiter from 'infra/attempt-limiter.js';

describe('attemptLimiter — fallback local (Map)', () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    vi.useRealTimers();
  });

  it('permite até o limite e bloqueia a tentativa seguinte', async () => {
    const key = 'totp:limite-1';

    for (let attempt = 1; attempt <= 5; attempt++) {
      expect(await attemptLimiter.consume(key)).toStrictEqual({ success: true });
    }

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: false });
  });

  it('não mistura chaves diferentes', async () => {
    expect(await attemptLimiter.consume('totp:chave-a')).toStrictEqual({ success: true });
    expect(await attemptLimiter.consume('totp:chave-b')).toStrictEqual({ success: true });
    expect(await attemptLimiter.consume('totp:chave-a')).toStrictEqual({ success: true });
  });

  it('respeita o limite recebido em options', async () => {
    const key = 'totp:limite-custom';

    expect(await attemptLimiter.consume(key, { limit: 2 })).toStrictEqual({ success: true });
    expect(await attemptLimiter.consume(key, { limit: 2 })).toStrictEqual({ success: true });
    expect(await attemptLimiter.consume(key, { limit: 2 })).toStrictEqual({ success: false });
  });

  it('expira a janela e volta a liberar', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const key = 'totp:janela-expira';

    for (let attempt = 1; attempt <= 5; attempt++) {
      await attemptLimiter.consume(key);
    }

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: false });

    vi.setSystemTime(new Date('2026-01-01T00:05:01Z'));

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: true });
  });

  it('não estende a janela em tentativas negadas', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const key = 'totp:janela-fixa';

    for (let attempt = 1; attempt <= 5; attempt++) {
      await attemptLimiter.consume(key);
    }

    vi.setSystemTime(new Date('2026-01-01T00:04:00Z'));

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: false });

    vi.setSystemTime(new Date('2026-01-01T00:05:01Z'));

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: true });
  });

  it('reset libera novamente', async () => {
    const key = 'totp:reset';

    for (let attempt = 1; attempt <= 6; attempt++) {
      await attemptLimiter.consume(key);
    }

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: false });

    await attemptLimiter.reset(key);

    expect(await attemptLimiter.consume(key)).toStrictEqual({ success: true });
  });
});

describe('attemptLimiter — Upstash REST', () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  });

  afterEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('consulta o pipeline INCR + EXPIRE NX e libera dentro do limite', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([{ result: 1 }, { result: 1 }]),
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await attemptLimiter.consume('totp:upstash-1')).toStrictEqual({ success: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.upstash.io/pipeline');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer test-token');
    expect(JSON.parse(options.body)).toStrictEqual([
      ['INCR', 'totp:upstash-1'],
      ['EXPIRE', 'totp:upstash-1', 300, 'NX'],
    ]);
  });

  it('bloqueia quando o INCR excede o limite', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve([{ result: 6 }, { result: 0 }]),
      }),
    );

    expect(await attemptLimiter.consume('totp:upstash-2', { limit: 5 })).toStrictEqual({ success: false });
  });

  it('falha aberto (fail-open) quando o Upstash está indisponível', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('upstash fora do ar')));

    expect(await attemptLimiter.consume('totp:upstash-3')).toStrictEqual({ success: true });
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });
});

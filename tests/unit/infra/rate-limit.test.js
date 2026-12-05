import rateLimit from 'infra/rate-limit.js';

function withEnvironment(environment, callback) {
  const previousValues = Object.keys(environment).map((key) => [key, process.env[key]]);

  for (const [key, value] of Object.entries(environment)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    return callback();
  } finally {
    for (const [key, value] of previousValues) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

describe('getLimit', () => {
  it('não deve limitar nenhuma rota sem a configuração RATE_LIMITS', () => {
    const limit = withEnvironment({ RATE_LIMITS: undefined }, () => {
      return rateLimit.getLimit('POST', '/api/v1/contents', '127.0.0.1');
    });

    expect(limit).toBeUndefined();
  });

  it('deve aplicar o limite específico de POST /api/v1/contents', () => {
    const limit = withEnvironment({ RATE_LIMITS: JSON.stringify({ rateLimitPaths: ['/api/v1'] }) }, () => {
      return rateLimit.getLimit('POST', '/api/v1/contents', '127.0.0.1');
    });

    expect(limit).toStrictEqual({
      requests: 50,
      window: '30 m',
      identifier: '127.0.0.1:POST:/api/v1/contents',
    });
  });

  it('deve aplicar o limite geral em rotas dentro do prefixo sem limite próprio', () => {
    const limit = withEnvironment({ RATE_LIMITS: JSON.stringify({ rateLimitPaths: ['/api/v1'] }) }, () => {
      return rateLimit.getLimit('GET', '/api/v1/status', '127.0.0.1');
    });

    expect(limit).toStrictEqual({
      requests: 1000,
      window: '5 m',
      identifier: '127.0.0.1',
    });
  });

  it('não deve limitar rotas fora do prefixo configurado', () => {
    const limit = withEnvironment({ RATE_LIMITS: JSON.stringify({ rateLimitPaths: ['/api/v1'] }) }, () => {
      return rateLimit.getLimit('GET', '/recentes/pagina/1', '127.0.0.1');
    });

    expect(limit).toBeUndefined();
  });

  it('deve permitir sobrescrever o limite de uma rota pela configuração', () => {
    const configuration = JSON.stringify({
      rateLimitPaths: ['/api/v1'],
      'POST /api/v1/contents': { requests: 10, window: '1 m' },
    });

    const limit = withEnvironment({ RATE_LIMITS: configuration }, () => {
      return rateLimit.getLimit('POST', '/api/v1/contents', '127.0.0.1');
    });

    expect(limit.requests).toBe(10);
    expect(limit.window).toBe('1 m');
  });
});

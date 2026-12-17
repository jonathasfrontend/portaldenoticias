import logger from 'infra/logger.js';
import rateLimit from 'infra/rate-limit.js';

import { middleware } from '../../middleware.public.js';

// Fail-closed/fail-open do catch do middleware (spec §10.2): erro do limitador
// em rota sensível -> 503 JSON; em rota geral -> segue (NextResponse.next()).
// `isSensitiveRoute` fica real (Task 4); só `check` é sobrescrito para rejeitar.
vi.mock('infra/rate-limit.js', async (importOriginal) => {
  const actual = await importOriginal();

  return { default: Object.freeze({ ...actual.default, check: vi.fn() }) };
});

vi.mock('infra/logger.js', () => ({
  default: Object.freeze({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

vi.mock('infra/under-maintenance', () => ({
  default: Object.freeze({ check: vi.fn(() => undefined) }),
}));

vi.mock('infra/webserver.js', () => ({
  default: Object.freeze({
    host: 'http://localhost:3000',
    isBuildTime: false,
    isProduction: false,
    isServerlessRuntime: false,
  }),
}));

const LIMITER_ERROR = Object.assign(new Error('Upstash não respondeu dentro de 4s.'), {
  action: 'Verifique se o serviço Upstash está disponível.',
  statusCode: 503,
});

describe('middleware — fail-closed em rota sensível', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateLimit.check.mockRejectedValue(LIMITER_ERROR);
  });

  it('rota sensível com erro do limitador -> 503 JSON com message/action', async () => {
    const response = await middleware({ method: 'POST', nextUrl: new URL('http://localhost:3000/api/v1/users') });

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/json');

    const body = await response.json();

    expect(body.message).toBe('Upstash não respondeu dentro de 4s.');
    expect(body.action).toBe('Verifique se o serviço Upstash está disponível.');
    expect(logger.error).toHaveBeenCalled();
  });

  it('rota geral com erro do limitador -> fail-open (sem 503)', async () => {
    const response = await middleware({ method: 'GET', nextUrl: new URL('http://localhost:3000/api/v1/contents') });

    expect(response.status).not.toBe(503);
    expect(logger.error).toHaveBeenCalled();
  });
});

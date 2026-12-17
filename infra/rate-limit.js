import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { ServiceError } from 'errors';
import ip from 'models/ip.js';

// Chaves explícitas das rotas sensíveis. O middleware usa este mapa para
// decidir entre fail-closed (rotas sensíveis) e fail-open (rotas gerais)
// quando o limitador falha — ver `docs/prd/01-arquitetura.md` §2.
const SENSITIVE_ROUTES = new Set([
  'POST /api/v1/sessions',
  'DELETE /api/v1/sessions',
  'POST /api/v1/users',
  'PATCH /api/v1/activation',
  'POST /api/v1/recovery',
  'PATCH /api/v1/recovery',
  'POST /api/v1/contents',
]);

function isSensitiveRoute(method, path) {
  return SENSITIVE_ROUTES.has(`${method} ${path}`);
}

// Instâncias do `Ratelimit` são imutáveis para um dado par `requests:window`,
// então uma instância por processo basta: evita recriar o cliente Redis e o
// limiter a cada requisição.
const ratelimitInstances = new Map();

function getRatelimitInstance(limit) {
  const cacheKey = `${limit.requests}:${limit.window}`;

  if (!ratelimitInstances.has(cacheKey)) {
    ratelimitInstances.set(
      cacheKey,
      new Ratelimit({
        redis: Redis.fromEnv(),
        limiter: Ratelimit.slidingWindow(limit.requests, limit.window),
      }),
    );
  }

  return ratelimitInstances.get(cacheKey);
}

async function check(request) {
  // 1) O limite é resolvido ANTES de qualquer contato com o Upstash: sem
  // `rateLimitPaths`, dev/test nunca toca o serviço (spec §10.2).
  const limit = getLimit(request.method, request.nextUrl.pathname, ip.extractFromRequest(request));

  if (!limit) {
    return { success: true };
  }

  // 2) Com limite configurado, credenciais ausentes são erro em qualquer
  // runtime: limitar sem Upstash é falha de configuração, não fail-open.
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new ServiceError({
      message: 'Variáveis de ambiente UPSTASH_REDIS_REST_URL ou UPSTASH_REDIS_REST_TOKEN não encontradas.',
      action: 'Configure UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN ou remova os paths de RATE_LIMITS.',
      context: {
        upstashRedisRestUrl: Boolean(process.env.UPSTASH_REDIS_REST_URL),
        upstashRedisRestToken: Boolean(process.env.UPSTASH_REDIS_REST_TOKEN),
      },
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:CHECK:ENV_MISSING',
      statusCode: 503,
    });
  }

  let timeout;

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timeout = setTimeout(() => {
        reject(new Error('Upstash não respondeu dentro de 4s.'));
      }, 4000);
    });

    return await Promise.race([getRatelimitInstance(limit).limit(limit.identifier), timeoutPromise]);
  } catch (error) {
    throw new ServiceError({
      message: error.message,
      action: 'Verifique se o serviço Upstash está disponível.',
      stack: error.stack,
      context: {
        method: request.method,
        path: request.nextUrl.pathname,
      },
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:CHECK',
    });
  } finally {
    clearTimeout(timeout);
  }
}

function parseRateLimitsFromEnvironment() {
  if (!process.env.RATE_LIMITS) {
    return {};
  }

  try {
    return JSON.parse(process.env.RATE_LIMITS);
  } catch (error) {
    throw new ServiceError({
      message: 'A variável RATE_LIMITS não é um JSON válido.',
      action: 'Corrija o JSON de RATE_LIMITS no ambiente.',
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:GET_LIMIT:INVALID_CONFIG',
      statusCode: 503,
      cause: error.stack,
    });
  }
}

function getLimit(method, path, ip) {
  // Limites conferidos contra `docs/prd/01-arquitetura.md` §2 (Fase 3, Item 5).
  // Continuam inertes até `RATE_LIMITS` trazer `rateLimitPaths` (Fase 0A,
  // known-issue) — o valor de cada rota abaixo é a referência da revisão.
  const defaultLimits = {
    // Known-issue (Fase 0A do PRD): sem `rateLimitPaths` preenchido, NENHUMA rota
    // é limitada — o `return` abaixo acontece antes de qualquer verificação.
    // A configuração vive em `RATE_LIMITS` (JSON) no ambiente, ex.:
    // RATE_LIMITS='{"rateLimitPaths":["/api/v1"]}'
    rateLimitPaths: [],
    general: {
      requests: 1000,
      window: '5 m',
    },
    'PATCH /api/v1/activation': {
      requests: 50,
      window: '30 m',
    },
    'POST /api/v1/contents': {
      requests: 50,
      window: '30 m',
    },
    'POST /api/v1/recovery': {
      requests: 50,
      window: '30 m',
    },
    'PATCH /api/v1/recovery': {
      requests: 50,
      window: '30 m',
    },
    'DELETE /api/v1/sessions': {
      requests: 50,
      window: '30 m',
    },
    'POST /api/v1/sessions': {
      requests: 50,
      window: '30 m',
    },
    'POST /api/v1/users': {
      requests: 50,
      window: '30 m',
    },
  };

  const configurationFromEnvironment = parseRateLimitsFromEnvironment();
  const configuration = { ...defaultLimits, ...configurationFromEnvironment };

  if (!configuration.rateLimitPaths.find((rateLimitPath) => path?.startsWith(rateLimitPath))) {
    return;
  }

  const limitKey = configuration[`${method} ${path}`] ? `${method} ${path}` : 'general';

  const limit = {
    requests: configuration[limitKey].requests,
    window: configuration[limitKey].window,
    identifier: limitKey === 'general' ? `${ip}` : `${ip}:${method}:${path}`,
  };

  return limit;
}

export default Object.freeze({
  check,
  getLimit,
  isSensitiveRoute,
});

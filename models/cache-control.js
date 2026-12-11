import { InternalServerError } from 'errors';

function setCacheControl(res, cacheControl) {
  const cacheControlHeader = res.getHeaders()['cache-control'];

  if (cacheControlHeader?.toLowerCase() === cacheControl.toLowerCase()) return;

  res.setHeader('Cache-Control', cacheControl);

  const setHeader = res.setHeader;

  res.setHeader = (name, value) => {
    if (name.toLowerCase() === 'cache-control') {
      throw new InternalServerError({
        message: `Header Cache-Control já foi definido.`,
        errorLocationCode: 'MODEL:CACHE_CONTROL:DIFFERENT_CACHE_CONTROL_ALREADY_DEFINED',
      });
    }
    return setHeader(name, value);
  };
}

function noCache(_, res, next) {
  setCacheControl(res, 'no-cache, no-store, max-age=0, must-revalidate');
  if (next) return next();
}

// Para endpoints autenticados: cache só no navegador do usuário, nunca
// compartilhado em CDN/proxy (`public, s-maxage` vazaria resposta protegida
// porque a chave de cache ignora cookies — SEC-005 da auditoria).
function privateMaxAge(maxAge = 0) {
  if (!Number.isInteger(maxAge)) throw new TypeError('maxAge must be an integer.');

  return (_, res, next) => {
    setCacheControl(res, `private, max-age=${maxAge.toString()}, must-revalidate`);
    if (next) return next();
  };
}

function swrMaxAge(maxAge = 10, staleWhileRevalidate = 60) {
  if (!Number.isInteger(maxAge)) throw new TypeError('maxAge must be an integer.');
  if (!Number.isInteger(staleWhileRevalidate)) {
    throw new TypeError('staleWhileRevalidate must be an integer.');
  }

  return (_, res, next) => {
    setCacheControl(
      res,
      `public, s-maxage=${maxAge.toString()}, stale-while-revalidate=${staleWhileRevalidate.toString()}`,
    );
    if (next) return next();
  };
}

export default Object.freeze({
  noCache,
  privateMaxAge,
  swrMaxAge,
});

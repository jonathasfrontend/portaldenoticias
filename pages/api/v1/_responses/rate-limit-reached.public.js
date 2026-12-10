import snakeize from 'snakeize';

import { TooManyRequestsError } from 'errors';
import logger from 'infra/logger.js';
import cacheControl from 'models/cache-control';
import ip from 'models/ip.js';

export default function handler(request, response) {
  // Resposta de rate limit nunca pode ser cacheada por CDN/proxy: o próximo
  // visitante precisa receber o 429 do próprio IP, não o do anterior.
  cacheControl.noCache(request, response);

  const error = new TooManyRequestsError({
    context: {
      method: request.method,
      url: request.url,
      body: request.body,
      clientIp: ip.extractFromRequest(request),
      type: 'general',
    },
  });

  logger.error(snakeize(error));
  delete error.context;

  response.status(error.statusCode).json(snakeize(error));
}

import { truncate } from '@tabnews/helpers';
import { waitUntil } from '@vercel/functions';
import { randomUUID as uuidV4 } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import snakeize from 'snakeize';

import {
  ConflictError,
  ForbiddenError,
  InternalServerError,
  MethodNotAllowedError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  UnprocessableEntityError,
  ValidationError,
} from 'errors';
import { recordResponse } from 'infra/error-rate-monitor.js';
import logger from 'infra/logger.js';
import webserver from 'infra/webserver.js';
import ip from 'models/ip.js';

function injectRequestMetadata(request, response, next) {
  request.context = {
    ...request.context,
    requestId: request.headers['x-vercel-id'] || uuidV4(),
    clientIp: ip.extractFromRequest(request),
  };

  // `requestId` volta ao cliente para correlação direta com o log (Fase 3,
  // Item 5). O body de erro 5xx já carrega o mesmo valor.
  if (response?.setHeader && !response.headersSent) {
    response.setHeader('X-Request-Id', request.context.requestId);
  }

  if (next) {
    return next();
  }
}

function onNoMatchHandler(request, response) {
  if (request.method === 'OPTIONS') {
    return response.status(200).end();
  }

  injectRequestMetadata(request);
  const publicErrorObject = new MethodNotAllowedError({
    message: `Método "${request.method}" não permitido para "${request.url}".`,
    action: 'Utilize um método HTTP válido para este recurso.',
    requestId: request.context?.requestId || uuidV4(),
  });

  const privateErrorObject = { ...publicErrorObject, context: { ...request.context } };
  logger.info(snakeize(privateErrorObject));

  return errorResponse(response, publicErrorObject.statusCode, snakeize(publicErrorObject));
}

function onErrorHandler(error, request, response) {
  if (
    error instanceof UnauthorizedError ||
    error instanceof ValidationError ||
    error instanceof MethodNotAllowedError ||
    error instanceof NotFoundError ||
    error instanceof ForbiddenError ||
    error instanceof UnprocessableEntityError ||
    error instanceof TooManyRequestsError ||
    error instanceof ConflictError
  ) {
    const publicErrorObject = { ...error, requestId: request.context.requestId };

    const privateErrorObject = { ...publicErrorObject, context: { ...request.context } };
    logger.info(snakeize(privateErrorObject));

    return errorResponse(response, error.statusCode, snakeize(publicErrorObject));
  }

  const publicErrorObject = new InternalServerError({
    requestId: request.context?.requestId,
    errorId: error.errorId,
    statusCode: error.statusCode,
    errorLocationCode: error.errorLocationCode,
  });

  const privateErrorObject = {
    ...new InternalServerError({
      ...error,
      requestId: request.context?.requestId,
    }),
    context: { ...request.context },
  };

  logger.error(snakeize(privateErrorObject));

  return errorResponse(response, publicErrorObject.statusCode, snakeize(publicErrorObject));
}

function errorResponse(response, statusCode, publicErrorObject) {
  response.status(statusCode);

  const isStream = response.getHeader('Content-Type') === 'application/x-ndjson';
  if (isStream) {
    response.write(JSON.stringify(publicErrorObject) + '\n');
    response.end();
  }

  return response.json(publicErrorObject);
}

function logRequest(request, response, next) {
  const startedAt = performance.now();

  let resolve;
  const flushPromise = new Promise((res) => (resolve = res));

  waitUntil(flushPromise);

  let logged = false;

  function logCompletion() {
    if (logged) {
      return;
    }

    logged = true;

    logger.info(
      snakeize({
        message: 'Requisição concluída.',
        request_id: request.context?.requestId,
        method: request.method,
        route: request.url,
        status_code: response.statusCode,
        duration_ms: Math.round(performance.now() - startedAt),
        headers: clearHeaders(request.headers),
        body: clearBody(request.body),
        context: clearContext(request.context),
      }),
    );

    // Observabilidade do Item 5: toda resposta alimenta a janela de 5xx.
    recordResponse(response.statusCode).catch(() => {});
  }

  function flush() {
    logCompletion();
    Promise.resolve(logger.flush?.()).then(resolve, resolve);
  }

  response.on('finish', flush);
  response.on('close', flush);

  return next();
}

const headersToRedact = ['authorization', 'cookie'];
const headerToOmit = [
  'access-control-allow-headers',
  'forwarded',
  'x-vercel-proxy-signature',
  'x-vercel-sc-headers',
  'x-vercel-oidc-token',
];

function clearHeaders(headers) {
  const cleanHeaders = { ...headers };

  headersToRedact.forEach((header) => {
    if (cleanHeaders[header]) {
      cleanHeaders[header] = '**';
    }
  });

  headerToOmit.forEach((header) => {
    delete cleanHeaders[header];
  });

  return [cleanHeaders];
}

const bodyToRedact = ['email', 'password', 'secret', 'code'];

function clearBody(requestBody) {
  const cleanBody = { ...requestBody };

  if (typeof cleanBody.body === 'string') {
    cleanBody.body = truncate(cleanBody.body, 300);
  }

  bodyToRedact.forEach((key) => {
    if (cleanBody[key]) {
      cleanBody[key] = '**';
    }
  });

  return [cleanBody];
}

function clearContext(context) {
  const cleanContext = { ...context };

  if (cleanContext.user) {
    cleanContext.user = {
      id: context.user.id,
      username: context.user.username,
    };
  }

  return cleanContext;
}

function injectPaginationHeaders(pagination, endpoint, request, response) {
  const links = [];
  const baseUrl = `${webserver.host}${endpoint}`;

  const searchParams = new URLSearchParams();

  const acceptedParams = ['strategy', 'with_root', 'with_children', 'page', 'per_page'];

  acceptedParams.forEach((param) => {
    if (request?.query?.[param] !== undefined) {
      searchParams.set(param, request.query[param]);
    }
  });

  const pages = [
    { page: pagination.firstPage, rel: 'first' },
    { page: pagination.previousPage, rel: 'prev' },
    { page: pagination.nextPage, rel: 'next' },
    { page: pagination.lastPage, rel: 'last' },
  ];

  for (const { page, rel } of pages) {
    if (page) {
      searchParams.set('page', page);
      links.push(`<${baseUrl}?${searchParams.toString()}>; rel="${rel}"`);
    }
  }

  const linkHeaderString = links.join(', ');

  response.setHeader('Link', linkHeaderString);
  response.setHeader('X-Pagination-Total-Rows', pagination.totalRows);
}

const handlerOptions = {
  onNoMatch: onNoMatchHandler,
  onError: onErrorHandler,
};

export default Object.freeze({
  handlerOptions,
  injectRequestMetadata,
  logRequest,
  injectPaginationHeaders,
});

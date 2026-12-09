import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import feed from 'models/feed.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(requireAuthenticatedUser, getValidationHandler, getHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: 'Você precisa estar autenticado para acessar seu feed.',
      action: 'Faça login para continuar.',
      errorLocationCode: 'CONTROLLER:FEED:USER_NOT_AUTHENTICATED',
    });
  }

  return next();
}

function getValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    page: 'optional',
    per_page: 'optional',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const currentUser = request.context.user;

  const results = await feed.findFeed(currentUser.id, {
    page: request.query.page,
    per_page: request.query.per_page,
  });

  const secureContentValues = authorization.filterOutput(currentUser, 'read:content:list', results.rows);

  controller.injectPaginationHeaders(results.pagination, '/api/v1/feed', request, response);

  return response.status(200).json(secureContentValues);
}

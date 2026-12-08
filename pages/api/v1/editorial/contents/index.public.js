import { createRouter } from 'next-connect';

import { ForbiddenError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(canAccessEditorialPanel, getValidationHandler, getHandler)
  .handler(controller.handlerOptions);

const EDITORIAL_FEATURES = ['create:content:news', 'review:content', 'publish:content'];

function canAccessEditorialPanel(request, response, next) {
  const userTryingToAccess = request.context.user;

  if (!EDITORIAL_FEATURES.some((feature) => authorization.can(userTryingToAccess, feature))) {
    throw new ForbiddenError({
      message: 'Você não possui permissão para acessar o painel editorial.',
      action: 'Solicite um papel editorial a um administrador.',
      errorLocationCode: 'CONTROLLER:EDITORIAL:CONTENTS:FEATURE_NOT_FOUND',
    });
  }

  return next();
}

function getValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    status: 'optional',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const userTryingToGet = request.context.user;

  const statuses = request.query.status ? [request.query.status] : ['draft', 'in_review', 'scheduled'];

  const editorialContents = await content.findEditorialQueue(statuses);

  const secureOutputValues = authorization.filterOutput(userTryingToGet, 'read:content:list', editorialContents);

  return response.status(200).json(secureOutputValues);
}

import { createRouter } from 'next-connect';

import { ForbiddenError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import editorialAnalytics from 'models/editorial-analytics.js';
import validator from 'models/validator.js';

// Painel de decisão editorial: exige papel editorial. `create:content:news`
// NÃO basta - é feature de qualquer usuário que pode submeter notícia.
const EDITORIAL_FEATURES = ['review:content', 'publish:content', 'manage:sections'];

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .get(cacheControl.privateMaxAge(60), canAccessEditorialPanel, getValidationHandler, getHandler)
  .handler(controller.handlerOptions);

function canAccessEditorialPanel(request, response, next) {
  const userTryingToAccess = request.context.user;

  if (!EDITORIAL_FEATURES.some((feature) => authorization.can(userTryingToAccess, feature))) {
    throw new ForbiddenError({
      message: 'Você não possui permissão para acessar as métricas editoriais.',
      action: 'Solicite um papel editorial a um administrador.',
      errorLocationCode: 'CONTROLLER:ANALYTICS:EDITORIAL:FEATURE_NOT_FOUND',
    });
  }

  return next();
}

function getValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    section: 'optional',
    author: 'optional',
    range: 'optional',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const metrics = await editorialAnalytics.findEditorialMetrics(request.query);

  return response.status(200).json(metrics);
}

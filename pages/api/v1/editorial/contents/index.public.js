import { createRouter } from 'next-connect';

import { EDITORIAL_PANEL_STATUSES, EDITORIAL_QUEUE_STATUSES } from 'constants/content-status.js';
import { ForbiddenError, UnprocessableEntityError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import editorial from 'models/editorial.js';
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

  // O validador global de status aceita também `deleted`/`firewall`, que não
  // pertencem à fila editorial (BUG-030). O whitelist abaixo delimita a rota.
  if (cleanValues.status && !EDITORIAL_PANEL_STATUSES.includes(cleanValues.status)) {
    throw new UnprocessableEntityError({
      message: `"${cleanValues.status}" não é um status da fila editorial.`,
      action: 'Utilize draft, in_review, scheduled ou published.',
      errorLocationCode: 'CONTROLLER:EDITORIAL_CONTENTS:GET_HANDLER:INVALID_STATUS',
      key: 'status',
    });
  }

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const userTryingToGet = request.context.user;

  const statuses = request.query.status ? [request.query.status] : [...EDITORIAL_QUEUE_STATUSES];

  /** @type {import('models/contracts/editorial.js').EditorialContentList} */
  const editorialContents = await editorial.findEditorialQueue(statuses);

  /** @type {import('models/contracts/editorial.js').EditorialContentList} */
  const secureOutputValues = authorization.filterOutput(userTryingToGet, 'read:content:list', editorialContents);

  return response.status(200).json(secureOutputValues);
}

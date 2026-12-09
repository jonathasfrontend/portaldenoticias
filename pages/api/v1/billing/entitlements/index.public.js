import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import entitlement from 'models/entitlement.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(requireAuthenticatedUser, getHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: 'Você precisa estar autenticado para consultar sua assinatura.',
      action: 'Faça login para continuar.',
      errorLocationCode: 'CONTROLLER:BILLING:ENTITLEMENTS:USER_NOT_AUTHENTICATED',
    });
  }

  return next();
}

async function getHandler(request, response) {
  const entitlementFound = await entitlement.findActiveByUserId(request.context.user.id);

  return response.status(200).json({
    entitlement: entitlementFound,
    has_active_entitlement: Boolean(entitlementFound),
  });
}

import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import userTotp from 'models/user-totp.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(authentication.injectAnonymousOrUser, requireAuthenticatedUser, getHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: `Você precisa estar autenticado para gerenciar a autenticação de dois fatores.`,
      action: `Faça login e tente novamente.`,
      errorLocationCode: 'CONTROLLER:USERS:ME:TOTP:GET:UNAUTHENTICATED',
    });
  }

  return next();
}

async function getHandler(request, response) {
  const authenticatedUser = request.context.user;

  const status = await userTotp.getStatus({ userId: authenticatedUser.id });

  return response.status(200).json({
    enabled: status.enabled,
    recovery_codes_remaining: status.recoveryCodesRemaining,
  });
}

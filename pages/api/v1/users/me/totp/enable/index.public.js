import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import userTotp from 'models/user-totp.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .post(authentication.injectAnonymousOrUser, requireAuthenticatedUser, postValidationHandler, postHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: `Você precisa estar autenticado para gerenciar a autenticação de dois fatores.`,
      action: `Faça login e tente novamente.`,
      errorLocationCode: 'CONTROLLER:USERS:ME:TOTP:ENABLE:UNAUTHENTICATED',
    });
  }

  return next();
}

function postValidationHandler(request, response, next) {
  const cleanValues = validator(request.body, {
    code: 'required',
  });

  request.body = cleanValues;

  return next();
}

async function postHandler(request, response) {
  const authenticatedUser = request.context.user;

  const result = await userTotp.enable({
    userId: authenticatedUser.id,
    code: request.body.code,
  });

  return response.status(200).json({
    recovery_codes: result.recoveryCodes,
    enabled_at: result.enabledAt,
  });
}

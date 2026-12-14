import { createRouter } from 'next-connect';

import { TooManyRequestsError, UnauthorizedError } from 'errors';
import attemptLimiter from 'infra/attempt-limiter.js';
import authentication from 'models/authentication.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import userTotp from 'models/user-totp.js';
import user from 'models/user.js';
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
      errorLocationCode: 'CONTROLLER:USERS:ME:TOTP:SETUP:UNAUTHENTICATED',
    });
  }

  return next();
}

function postValidationHandler(request, response, next) {
  const cleanValues = validator(request.body, {
    password: 'required',
  });

  request.body = cleanValues;

  return next();
}

async function postHandler(request, response) {
  const authenticatedUser = request.context.user;

  const { success } = await attemptLimiter.consume(`totp:${authenticatedUser.id}`);

  if (!success) {
    throw new TooManyRequestsError({
      message: `Você excedeu o limite de tentativas de senha.`,
      action: `Aguarde alguns minutos antes de tentar novamente.`,
      errorLocationCode: 'CONTROLLER:USERS:ME:TOTP:SETUP:TOO_MANY_ATTEMPTS',
    });
  }

  const userFound = await user.findOneById(authenticatedUser.id);

  await authentication.comparePasswords(request.body.password, userFound.password);

  const setup = await userTotp.createSetup({
    userId: authenticatedUser.id,
    username: authenticatedUser.username,
  });

  await attemptLimiter.reset(`totp:${authenticatedUser.id}`);

  return response.status(200).json({
    secret: setup.secret,
    uri: setup.uri,
  });
}

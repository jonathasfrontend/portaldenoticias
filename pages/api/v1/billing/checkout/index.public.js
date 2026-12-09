import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import billing from 'models/billing.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .post(requireAuthenticatedUser, postValidationHandler, postHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: 'Você precisa estar autenticado para assinar.',
      action: 'Faça login para continuar.',
      errorLocationCode: 'CONTROLLER:BILLING:CHECKOUT:USER_NOT_AUTHENTICATED',
    });
  }

  return next();
}

function postValidationHandler(request, response, next) {
  const cleanValues = validator(request.body, {
    plan: 'required',
    provider: 'optional',
  });

  request.body = cleanValues;

  return next();
}

async function postHandler(request, response) {
  const checkout = await billing.createCheckout(request.context.user, request.body);

  return response.status(201).json(checkout);
}

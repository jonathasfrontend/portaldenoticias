import { createRouter } from 'next-connect';

import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import ip from 'models/ip.js';
import subscription from 'models/subscription.js';
import turnstile from 'models/turnstile.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .post(postValidationHandler, postHandler)
  .patch(patchValidationHandler, patchHandler)
  .delete(deleteValidationHandler, deleteHandler)
  .handler(controller.handlerOptions);

async function postValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    email: 'required',
    frequency: 'optional',
    turnstile_token: 'optional',
  });

  request.body = cleanBodyValues;

  // Fase 0A, Item 2: com `TURNSTILE_SECRET_KEY` configurada, o token é
  // obrigatório e verificado; sem a chave (dev), a verificação é pulada.
  await turnstile.verify({
    turnstile_token: cleanBodyValues.turnstile_token,
    remoteip: ip.extractFromRequest(request),
  });

  return next();
}

async function postHandler(request, response) {
  const createdSubscription = await subscription.requestSubscription(request.body);

  return response.status(201).json(createdSubscription);
}

function patchValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    token: 'required',
  });

  request.body = cleanBodyValues;

  return next();
}

async function patchHandler(request, response) {
  const confirmedSubscription = await subscription.confirmByToken(request.body.token);

  return response.status(200).json(confirmedSubscription);
}

function deleteValidationHandler(request, response, next) {
  const cleanQueryValues = validator(request.query, {
    token: 'required',
  });

  request.query = cleanQueryValues;

  return next();
}

async function deleteHandler(request, response) {
  const unsubscribed = await subscription.unsubscribeByToken(request.query.token);

  return response.status(200).json(unsubscribed);
}

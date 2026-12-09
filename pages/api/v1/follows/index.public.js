import { createRouter } from 'next-connect';

import { UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import follow from 'models/follow.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(requireAuthenticatedUser, getHandler)
  .post(requireAuthenticatedUser, postValidationHandler, postHandler)
  .delete(requireAuthenticatedUser, deleteValidationHandler, deleteHandler)
  .handler(controller.handlerOptions);

function requireAuthenticatedUser(request, response, next) {
  if (!request.context.user.id) {
    throw new UnauthorizedError({
      message: 'Você precisa estar autenticado para seguir editorias e autores.',
      action: 'Faça login para continuar.',
      errorLocationCode: 'CONTROLLER:FOLLOWS:USER_NOT_AUTHENTICATED',
    });
  }

  return next();
}

async function getHandler(request, response) {
  const followsFound = await follow.findAllByUserId(request.context.user.id);

  return response.status(200).json(followsFound);
}

function postValidationHandler(request, response, next) {
  const cleanValues = validator(request.body, {
    target_type: 'required',
    target_id: 'required',
  });

  request.body = cleanValues;

  return next();
}

async function postHandler(request, response) {
  const followCreated = await follow.follow(request.context.user.id, request.body);

  return response.status(201).json(followCreated);
}

function deleteValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    target_type: 'required',
    target_id: 'required',
  });

  request.query = cleanValues;

  return next();
}

async function deleteHandler(request, response) {
  const followRemoved = await follow.unfollow(request.context.user.id, request.query);

  return response.status(200).json(followRemoved ?? null);
}

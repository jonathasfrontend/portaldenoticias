import { createRouter } from 'next-connect';

import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import homeSlot from 'models/home-slot.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(10), getValidationHandler, getHandler)
  .put(
    cacheControl.noCache,
    authentication.injectAnonymousOrUser,
    putValidationHandler,
    authorization.canRequest('publish:content'),
    putHandler,
  )
  .delete(
    cacheControl.noCache,
    authentication.injectAnonymousOrUser,
    deleteValidationHandler,
    authorization.canRequest('publish:content'),
    deleteHandler,
  )
  .handler(controller.handlerOptions);

function getValidationHandler(request, response, next) {
  // Query vazia é válida: GET sem parâmetros retorna todos os slots.
  if (Object.keys(request.query).length === 0) {
    return next();
  }

  const cleanValues = validator(request.query, {
    is_breaking: 'optional',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const userTryingToGet = user.createAnonymous();

  if (request.query.is_breaking) {
    const breakingContents = await homeSlot.findBreaking();
    const secureBreakingValues = authorization.filterOutput(userTryingToGet, 'read:content:list', breakingContents);

    return response.status(200).json(secureBreakingValues);
  }

  const slots = await homeSlot.findAll();

  const secureSlots = slots.map((slot) => ({
    slot_key: slot.slot_key,
    position: slot.position,
    expires_at: slot.expires_at,
    content: authorization.filterOutput(userTryingToGet, 'read:content', slot.content),
  }));

  return response.status(200).json(secureSlots);
}

function putValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    slot_key: 'required',
    content_id: 'required',
    position: 'optional',
    expires_at: 'optional',
  });

  request.body = cleanBodyValues;

  return next();
}

async function putHandler(request, response) {
  const slot = await homeSlot.set(request.body);

  const contentFound = await content.findOne({
    where: {
      id: slot.content_id,
    },
    attributes: {
      exclude: ['body'],
    },
  });

  const secureContent = authorization.filterOutput(request.context.user, 'read:content', contentFound);

  return response.status(200).json({
    slot_key: slot.slot_key,
    position: slot.position,
    expires_at: slot.expires_at,
    content: secureContent,
  });
}

function deleteValidationHandler(request, response, next) {
  const cleanQueryValues = validator(request.query, {
    slot_key: 'required',
  });

  request.query = cleanQueryValues;

  return next();
}

async function deleteHandler(request, response) {
  const removedSlot = await homeSlot.remove(request.query.slot_key);

  return response.status(200).json(removedSlot ?? { slot_key: request.query.slot_key });
}

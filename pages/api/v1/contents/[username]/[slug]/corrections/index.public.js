import { createRouter } from 'next-connect';

import { ForbiddenError, NotFoundError, ValidationError } from 'errors';
import { revalidateContentPaths } from 'infra/revalidation.js';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import correction from 'models/correction.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(10), getValidationHandler, getHandler)
  .post(
    cacheControl.noCache,
    authentication.injectAnonymousOrUser,
    postValidationHandler,
    authorization.canRequest('update:content'),
    postHandler,
  )
  .handler(controller.handlerOptions);

function getValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const contentFound = await content.findOne({
    where: {
      owner_username: request.query.username,
      slug: request.query.slug,
      status: ['published', 'corrected'],
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: 'Verifique se o "slug" está digitado corretamente.',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:CORRECTIONS:GET_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  const correctionsFound = await correction.findAllByContentId(contentFound.id);

  return response.status(200).json(correctionsFound);
}

function postValidationHandler(request, response, next) {
  const cleanQueryValues = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  request.query = cleanQueryValues;

  request.body = validator(request.body, {
    text: 'required',
  });

  return next();
}

async function postHandler(request, response) {
  const userTryingToPost = request.context.user;

  const contentToBeCorrected = await content.findOne({
    where: {
      owner_username: request.query.username,
      slug: request.query.slug,
      status: ['draft', 'published', 'corrected'],
    },
  });

  if (!contentToBeCorrected) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: 'Verifique se o "slug" está digitado corretamente.',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:CORRECTIONS:POST_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  if (contentToBeCorrected.parent_id) {
    throw new ValidationError({
      message: 'Correções são permitidas apenas em conteúdos raiz.',
      action: 'Crie a correção na publicação principal.',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:CORRECTIONS:POST_HANDLER:NOT_ROOT_CONTENT',
      key: 'parent_id',
      statusCode: 400,
    });
  }

  if (!authorization.can(userTryingToPost, 'update:content', contentToBeCorrected)) {
    throw new ForbiddenError({
      message: 'Você não possui permissão para registrar correções neste conteúdo.',
      action: 'Verifique se você é o autor do conteúdo ou possui a feature "update:content:others".',
      errorLocationCode: 'CONTROLLER:CORRECTIONS:POST_HANDLER:USER_CANT_UPDATE_CONTENT',
    });
  }

  const createdCorrection = await correction.create(contentToBeCorrected.id, userTryingToPost.id, request.body);

  // Correção em matéria publicada altera o bloco visível na página: revalida
  // agora em vez de esperar o ISR de 300s.
  if (contentToBeCorrected.status === 'published') {
    await revalidateContentPaths(response, contentToBeCorrected);
  }

  return response.status(201).json(createdCorrection);
}

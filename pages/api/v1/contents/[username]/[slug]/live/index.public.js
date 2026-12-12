import { createRouter } from 'next-connect';

import { ForbiddenError, NotFoundError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import livePost from 'models/live-post.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(getValidationHandler, getHandler)
  .post(authentication.injectAnonymousOrUser, postValidationHandler, postHandler)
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
    attributes: {
      exclude: ['body'],
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: 'Verifique se o "slug" está digitado corretamente.',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:LIVE:GET_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  const posts = await livePost.findAllByContentId(contentFound.id);

  return response.status(200).json(posts);
}

function postValidationHandler(request, response, next) {
  const cleanQueryValues = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  request.query = cleanQueryValues;

  const cleanBodyValues = validator(request.body, {
    body: 'required',
  });

  request.body = cleanBodyValues;

  return next();
}

async function postHandler(request, response) {
  const { username, slug } = request.query;
  const { body } = request.body;

  const contentFound = await content.findOne({
    where: {
      owner_username: username,
      slug,
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: 'Verifique se o "slug" está digitado corretamente.',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:LIVE:POST_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  const userTryingToPost = request.context.user;

  // Cobertura ao vivo é formato editorial: só `news` publicada ou corrigida
  // aceita entrada, e quem posta precisa ser o dono da matéria ou ter
  // `review:content` (editor/chefe). `can()` resolve o caso dono sem a
  // feature (repórter).
  const isEditableLiveContent =
    contentFound.type === 'news' && ['published', 'corrected'].includes(contentFound.status);

  if (!isEditableLiveContent || !authorization.can(userTryingToPost, 'review:content', contentFound)) {
    throw new ForbiddenError({
      message: 'Esta cobertura ao vivo não aceita sua entrada.',
      action: 'Verifique se a matéria está publicada e se você é o autor ou possui "review:content".',
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:LIVE:POST_HANDLER:NOT_EDITABLE_CONTENT',
    });
  }

  const createdPost = await livePost.create(contentFound.id, { body });

  return response.status(201).json(createdPost);
}

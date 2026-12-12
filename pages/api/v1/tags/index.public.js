import { createRouter } from 'next-connect';
import slug from 'slug';

import { UnprocessableEntityError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import tag from 'models/tag.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(60), getHandler)
  .post(
    cacheControl.noCache,
    authentication.injectAnonymousOrUser,
    postValidationHandler,
    authorization.canRequest('manage:sections'),
    postHandler,
  )
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  const tagsFound = await tag.findAll();

  return response.status(200).json(tagsFound);
}

function postValidationHandler(request, response, next) {
  request.body = validator(request.body, {
    slug: 'optional',
    name: 'required',
  });

  return next();
}

async function postHandler(request, response) {
  const postedTag = { ...request.body };

  if (!postedTag.slug) {
    postedTag.slug = slug(postedTag.name, { lowercase: true });
  }

  const existingTag = await tag.findOneBySlug(postedTag.slug);

  if (existingTag) {
    throw new UnprocessableEntityError({
      message: `Já existe uma tag com o slug "${postedTag.slug}".`,
      action: `Utilize um "slug" diferente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:POST_HANDLER:SLUG_ALREADY_EXISTS',
      key: 'slug',
    });
  }

  const createdTag = await tag.create(postedTag);

  return response.status(201).json(createdTag);
}

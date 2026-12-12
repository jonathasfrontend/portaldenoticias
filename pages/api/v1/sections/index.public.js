import { createRouter } from 'next-connect';
import slug from 'slug';

import { UnprocessableEntityError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import section from 'models/section.js';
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
  const sectionsFound = await section.findAll();

  return response.status(200).json(sectionsFound);
}

function postValidationHandler(request, response, next) {
  request.body = validator(request.body, {
    slug: 'optional',
    name: 'required',
    position: 'optional',
    parent_id: 'optional',
  });

  return next();
}

async function postHandler(request, response) {
  const postedSection = { ...request.body };

  if (!postedSection.slug) {
    postedSection.slug = slug(postedSection.name, { lowercase: true });
  }

  const existingSection = await section.findOneBySlug(postedSection.slug);

  if (existingSection) {
    throw new UnprocessableEntityError({
      message: `Já existe uma editoria com o slug "${postedSection.slug}".`,
      action: `Utilize um "slug" diferente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:SECTIONS:POST_HANDLER:SLUG_ALREADY_EXISTS',
      key: 'slug',
    });
  }

  const createdSection = await section.create(postedSection);

  return response.status(201).json(createdSection);
}

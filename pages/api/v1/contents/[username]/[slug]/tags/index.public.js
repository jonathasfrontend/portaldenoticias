import { createRouter } from 'next-connect';
import slug from 'slug';

import { ForbiddenError, NotFoundError, ValidationError } from 'errors';
import database from 'infra/database.js';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import tag from 'models/tag.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(10), getValidationHandler, getHandler)
  .put(cacheControl.noCache, authentication.injectAnonymousOrUser, putValidationHandler, putHandler)
  .handler(controller.handlerOptions);

function getValidationHandler(request, response, next) {
  request.query = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  return next();
}

async function getHandler(request, response) {
  const contentFound = await content.findOne({
    where: {
      owner_username: request.query.username,
      slug: request.query.slug,
      status: ['draft', 'in_review', 'scheduled', 'published', 'corrected'],
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: `Verifique se o "slug" está digitado corretamente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:GET_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  const tagsFound = await tag.findAllByContentId(contentFound.id);

  return response.status(200).json(tagsFound);
}

function putValidationHandler(request, response, next) {
  request.query = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  request.body = validator(request.body, {
    tags: 'required',
  });

  const tags = request.body.tags;

  if (!Array.isArray(tags) || tags.length === 0 || tags.length > 10) {
    throw new ValidationError({
      message: `"tags" deve ser uma lista de 1 a 10 nomes.`,
      action: `Ajuste os dados enviados e tente novamente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:PUT_HANDLER:INVALID_TAGS_LIST',
      statusCode: 422,
      key: 'tags',
    });
  }

  request.body.tags = tags.map((tagName) => String(tagName).trim()).filter((tagName) => tagName.length > 0);

  if (request.body.tags.some((tagName) => tagName.length > 50)) {
    throw new ValidationError({
      message: `Cada tag deve ter no máximo 50 caracteres.`,
      action: `Ajuste os dados enviados e tente novamente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:PUT_HANDLER:TAG_TOO_LONG',
      statusCode: 422,
      key: 'tags',
    });
  }

  return next();
}

async function putHandler(request, response) {
  const userTryingToPut = request.context.user;

  const contentFound = await content.findOne({
    where: {
      owner_username: request.query.username,
      slug: request.query.slug,
      status: ['draft', 'in_review', 'scheduled', 'published', 'corrected'],
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: `Verifique se o "slug" está digitado corretamente.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:PUT_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  if (contentFound.parent_id) {
    throw new ValidationError({
      message: `Tags são permitidas apenas em conteúdos raiz.`,
      action: `Vincule as tags na publicação principal.`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:PUT_HANDLER:NOT_ROOT_CONTENT',
      statusCode: 400,
      key: 'parent_id',
    });
  }

  if (!authorization.can(userTryingToPut, 'review:content', contentFound)) {
    throw new ForbiddenError({
      message: `Você não possui permissão para editar as tags deste conteúdo.`,
      action: `Verifique se você é o autor do conteúdo ou possui "review:content".`,
      stack: new Error().stack,
      errorLocationCode: 'CONTROLLER:TAGS:PUT_HANDLER:USER_CANT_UPDATE_CONTENT',
    });
  }

  // Substitui o conjunto: tags novas são criadas on-demand pelo próprio
  // vínculo (a redação não precisa de manage:sections para isso). Dedupe por
  // slug: o mesmo nome repetido vira um único vínculo.
  const transaction = await database.transaction();

  try {
    await transaction.query('BEGIN');

    const tagOptions = { transaction };

    const linkedTags = [];
    const seenSlugs = new Set();

    for (const tagName of request.body.tags) {
      const tagSlug = slug(tagName, { lowercase: true });

      if (seenSlugs.has(tagSlug)) continue;
      seenSlugs.add(tagSlug);

      let tagFound = await tag.findOneBySlug(tagSlug);

      if (!tagFound) {
        tagFound = await tag.create({ name: tagName, slug: tagSlug }, tagOptions);
      }

      await tag.addContent(contentFound.id, tagFound.id, tagOptions);
      linkedTags.push(tagFound);
    }

    const linkedTagIds = linkedTags.map((linkedTag) => linkedTag.id);
    await tag.removeContents(contentFound.id, linkedTagIds, tagOptions);

    await transaction.query('COMMIT');
    await transaction.release();

    return response.status(200).json(linkedTags);
  } catch (error) {
    await transaction.query('ROLLBACK');
    await transaction.release();
    throw error;
  }
}

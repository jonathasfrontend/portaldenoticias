import { createRouter } from 'next-connect';

import { ForbiddenError, NotFoundError, UnauthorizedError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import entitlement from 'models/entitlement.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.noCache, authentication.injectAnonymousOrUser, getValidationHandler, getHandler)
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
  const userTryingToGet = request.context.user;

  if (!userTryingToGet.id) {
    throw new UnauthorizedError({
      message: 'Você precisa estar autenticado para acessar o texto completo.',
      action: 'Faça login para continuar.',
      errorLocationCode: 'CONTROLLER:CONTENT:FULL:GET_HANDLER:USER_NOT_AUTHENTICATED',
    });
  }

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
      errorLocationCode: 'CONTROLLER:CONTENT:FULL:GET_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  // Dono da matéria e reviewer passam sem consultar entitlement; os demais
  // precisam de assinatura ativa.
  const canReviewContent = authorization.can(userTryingToGet, 'review:content', contentFound);

  if (!canReviewContent) {
    const hasActiveEntitlement = Boolean(await entitlement.findActiveByUserId(userTryingToGet.id));

    if (!hasActiveEntitlement) {
      throw new ForbiddenError({
        message: 'Você não possui acesso ao texto completo deste conteúdo.',
        action: 'Verifique se você possui uma assinatura ativa.',
        errorLocationCode: 'CONTROLLER:CONTENT:FULL:GET_HANDLER:ENTITLEMENT_NOT_FOUND',
      });
    }
  }

  return response.status(200).json({ body: contentFound.body });
}

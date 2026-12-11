import { createRouter } from 'next-connect';

import { NotFoundError } from 'errors';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';
import revision from 'models/revision.js';
import validator from 'models/validator.js';

// P1.1 — histórico de revisões (leitura): quem revisa precisa comparar
// versões; a escrita continua em `content.update` (snapshot automático).
export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.privateMaxAge(30))
  .get(getValidationHandler, authorization.canRequest('review:content'), getHandler)
  .handler(controller.handlerOptions);

function getValidationHandler(request, response, next) {
  const cleanQueryValues = validator(request.query, {
    username: 'required',
    slug: 'required',
  });

  request.query = cleanQueryValues;

  return next();
}

async function getHandler(request, response) {
  const contentFound = await content.findOne({
    where: {
      owner_username: request.query.username,
      slug: request.query.slug,
    },
  });

  if (!contentFound) {
    throw new NotFoundError({
      message: `O conteúdo informado não foi encontrado no sistema.`,
      action: 'Verifique se o "slug" está digitado corretamente.',
      errorLocationCode: 'CONTROLLER:REVISIONS:GET_HANDLER:SLUG_NOT_FOUND',
      key: 'slug',
    });
  }

  const revisionsFound = await revision.findAllByContentId(contentFound.id);

  return response.status(200).json(revisionsFound);
}

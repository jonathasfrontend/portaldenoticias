import { createRouter } from 'next-connect';

import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import section from 'models/section.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .patch(
    cacheControl.noCache,
    authentication.injectAnonymousOrUser,
    patchValidationHandler,
    authorization.canRequest('manage:sections'),
    patchHandler,
  )
  .handler(controller.handlerOptions);

function patchValidationHandler(request, response, next) {
  request.query = validator(request.query, {
    id: 'required',
  });

  // O schema "position" aplica .default(0) no Joi: sem este guard, um PATCH
  // só de nome chegaria ao model com position=0 e resetaria a ordenação.
  const positionWasSent = request.body?.position !== undefined;

  request.body = validator(request.body, {
    name: 'optional',
    position: 'optional',
    parent_id: 'optional',
  });

  if (!positionWasSent) {
    delete request.body.position;
  }

  return next();
}

async function patchHandler(request, response) {
  // Slug é imutável (identidade de /editoria/[slug]): qualquer valor enviado
  // é descartado aqui, sem erro — o model nem o aceita.
  const updatedSection = await section.update(request.query.id, request.body);

  return response.status(200).json(updatedSection);
}

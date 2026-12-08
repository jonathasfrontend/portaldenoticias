import { createRouter } from 'next-connect';

import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import role from 'models/role.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .patch(authentication.injectUser, patchValidationHandler, authorization.canRequest('manage:roles'), patchHandler)
  .handler(controller.handlerOptions);

function patchValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    role: 'required',
    action: 'required',
  });

  request.body = cleanBodyValues;

  return next();
}

async function patchHandler(request, response) {
  const { username } = request.query;
  const { role: roleName, action } = request.body;

  const targetUser = await user.findOneByUsername(username);

  if (!targetUser) {
    return response.status(404).json({
      status_code: 404,
      name: 'NotFoundError',
      message: 'Usuário não encontrado.',
      action: 'Verifique se o username está correto.',
    });
  }

  let result;
  if (action === 'grant') {
    result = await role.grant(targetUser.id, roleName);
  } else if (action === 'revoke') {
    result = await role.revoke(targetUser.id, roleName);
  } else {
    return response.status(400).json({
      status_code: 400,
      name: 'ValidationError',
      message: 'Ação inválida.',
      action: 'Use "grant" ou "revoke".',
    });
  }

  return response.status(200).json(result);
}

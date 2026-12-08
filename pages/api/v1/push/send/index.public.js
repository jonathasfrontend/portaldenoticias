import { createRouter } from 'next-connect';

import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import pushSubscription from 'models/push-subscription.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(authentication.injectAnonymousOrUser)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .post(postValidationHandler, authorization.canRequest('publish:content'), postHandler)
  .handler(controller.handlerOptions);

function postValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    title: 'required',
    body: 'required',
    push_url: 'optional',
  });

  request.body = cleanBodyValues;

  return next();
}

async function postHandler(request, response) {
  const result = await pushSubscription.sendToAll({
    title: request.body.title,
    body: request.body.body,
    url: request.body.push_url,
  });

  return response.status(200).json(result);
}

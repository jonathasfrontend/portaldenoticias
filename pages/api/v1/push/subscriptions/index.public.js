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
  .post(postValidationHandler, authorization.canRequest('read:session'), postHandler)
  .patch(postValidationHandler, authorization.canRequest('read:session'), postHandler)
  .delete(deleteValidationHandler, authorization.canRequest('read:session'), deleteHandler)
  .handler(controller.handlerOptions);

function postValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    endpoint: 'required',
    p256dh: 'required',
    push_auth: 'required',
  });

  request.body = cleanBodyValues;

  return next();
}

async function postHandler(request, response) {
  const createdSubscription = await pushSubscription.createOrUpdate(
    {
      user_id: request.context.user.id,
      ...request.body,
    },
    request.headers['user-agent'],
  );

  return response.status(201).json(createdSubscription);
}

function deleteValidationHandler(request, response, next) {
  const cleanBodyValues = validator(request.body, {
    endpoint: 'required',
  });

  request.body = cleanBodyValues;

  return next();
}

async function deleteHandler(request, response) {
  const removedSubscription = await pushSubscription.removeByEndpoint(
    request.context.user.id,
    request.body.endpoint,
  );

  return response.status(200).json(removedSubscription ?? { endpoint: request.body.endpoint });
}

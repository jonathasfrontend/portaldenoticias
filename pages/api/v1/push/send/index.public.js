import { createRouter } from 'next-connect';

import { enqueue } from 'infra/queue.js';
import authentication from 'models/authentication.js';
import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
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
  const jobId = await enqueue('push-broadcast', {
    title: request.body.title,
    body: request.body.body,
    url: request.body.push_url,
  });

  return response.status(202).json({ queued: true, job_id: jobId });
}

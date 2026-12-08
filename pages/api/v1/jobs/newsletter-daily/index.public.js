import { createRouter } from 'next-connect';

import { assertCronSecret } from 'infra/jobs.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import subscription from 'models/subscription.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(getHandler)
  .post(getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  assertCronSecret(request);

  const result = await subscription.sendDailyDigest();

  return response.status(200).json(result);
}

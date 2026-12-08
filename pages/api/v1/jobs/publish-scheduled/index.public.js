import { createRouter } from 'next-connect';

import { assertCronSecret } from 'infra/jobs.js';
import cacheControl from 'models/cache-control';
import content from 'models/content.js';
import controller from 'models/controller.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(getHandler)
  .post(getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  assertCronSecret(request);

  const publishedContentIds = await content.publishScheduled();

  return response.status(200).json({ published: publishedContentIds });
}

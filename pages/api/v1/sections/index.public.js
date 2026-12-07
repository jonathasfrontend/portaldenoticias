import { createRouter } from 'next-connect';

import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import section from 'models/section.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(60), getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  const sectionsFound = await section.findAll();

  return response.status(200).json(sectionsFound);
}

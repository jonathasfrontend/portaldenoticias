import { createRouter } from 'next-connect';

import webserver from 'infra/webserver.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(60), getHandler)
  .handler(controller.handlerOptions);

function getHandler(request, response) {
  const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${webserver.host}/sitemap.xml`, ''].join('\n');

  response.setHeader('Content-Type', 'text/plain; charset=utf-8');

  return response.status(200).send(body);
}

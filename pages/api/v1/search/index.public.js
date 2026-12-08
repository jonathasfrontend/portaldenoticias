import { createRouter } from 'next-connect';

import authorization from 'models/authorization.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import search from 'models/search.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(10), getValidationHandler, getHandler)
  .handler(controller.handlerOptions);

function getValidationHandler(request, response, next) {
  const cleanValues = validator(request.query, {
    q: 'optional',
    section: 'optional',
    page: 'optional',
    per_page: 'optional',
  });

  request.query = cleanValues;

  return next();
}

async function getHandler(request, response) {
  const userTryingToGet = user.createAnonymous();

  const results = await search.search(request.query);

  const secureOutputValues = authorization.filterOutput(userTryingToGet, 'read:content:list', results.rows);

  controller.injectPaginationHeaders(results.pagination, '/api/v1/search', request, response);

  return response.status(200).json(secureOutputValues);
}

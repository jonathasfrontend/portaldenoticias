import { createRouter } from 'next-connect';

import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import titleVariant from 'models/title-variant.js';

// Configuração pública, cacheável, com flags que o cliente precisa conhecer
// (ex.: percentual do teste A/B de títulos). Segredos nunca entram aqui.
export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(60), getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  return response.status(200).json({
    ab_title_percent: titleVariant.getPercent(),
  });
}

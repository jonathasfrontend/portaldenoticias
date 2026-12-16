import { createRouter } from 'next-connect';

import { ValidationError } from 'errors';
import billing from 'models/billing.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';

// O webhook precisa do corpo cru para validar a assinatura HMAC.
export const config = {
  api: {
    bodyParser: false,
  },
};

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .post(readRawBody, postHandler)
  .handler(controller.handlerOptions);

// O compose do next-connect (`Router.exec`) só awaita a promise do primeiro
// handler da cadeia. Chamar `next()` dentro do listener de 'end' rodaria o
// `postHandler` fora da chain: erro viraria unhandledRejection e a requisição
// nunca responderia. Lendo o corpo com uma promise async, a cadeia volta a ser
// awaitada e o `onError` do controller trata qualquer exceção.
async function readRawBody(request, response, next) {
  request.rawBody = await new Promise((resolve, reject) => {
    let rawBody = '';

    request.setEncoding('utf8');

    request.on('data', (chunk) => {
      rawBody += chunk;
    });

    request.on('end', () => resolve(rawBody));
    request.on('error', reject);
  });

  return next();
}

async function postHandler(request, response) {
  const stripeSignature = request.headers[billing.STRIPE_WEBHOOK_HEADER];

  if (stripeSignature) {
    const result = await billing.processStripeWebhook(request.rawBody, stripeSignature);

    return response.status(200).json(result);
  }

  const signature = request.headers[billing.WEBHOOK_SIGNATURE_HEADER];

  billing.verifyWebhookSignature(request.rawBody, signature);

  let payload;

  try {
    payload = JSON.parse(request.rawBody);
  } catch {
    throw new ValidationError({
      message: 'O corpo do webhook não é um JSON válido.',
      action: 'Envie um JSON com os campos do evento de cobrança.',
      errorLocationCode: 'CONTROLLER:BILLING:WEBHOOK:INVALID_JSON',
      key: 'body',
    });
  }

  const result = await billing.processWebhook(payload);

  return response.status(200).json({
    received: true,
    event_type: result.event_type,
    duplicated: result.duplicated,
    entitlement: result.entitlement,
  });
}

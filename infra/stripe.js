import crypto from 'node:crypto';

import { ServiceError, UnauthorizedError } from 'errors';

const DEFAULT_API_BASE_URL = 'https://api.stripe.com';
const DEFAULT_TOLERANCE_SECONDS = 300;

function resolveApiBaseUrl() {
  if (process.env.NODE_ENV === 'production') {
    return DEFAULT_API_BASE_URL;
  }

  return process.env.STRIPE_API_BASE_URL || DEFAULT_API_BASE_URL;
}

function signWebhookPayload(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:SIGN_WEBHOOK_PAYLOAD:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

function parseSignatureHeader(signatureHeader) {
  if (typeof signatureHeader !== 'string' || signatureHeader.length === 0) {
    return null;
  }

  const parts = signatureHeader.split(',').map((part) => {
    const separatorIndex = part.indexOf('=');

    return separatorIndex === -1 ? null : [part.slice(0, separatorIndex).trim(), part.slice(separatorIndex + 1).trim()];
  });

  if (parts.some((part) => part === null)) {
    return null;
  }

  // `v0` e chaves desconhecidas são ignoradas por design (spec §9.2).
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);

  if (!Number.isInteger(timestamp) || signatures.length === 0) {
    return null;
  }

  return { timestamp, signatures };
}

function signaturesMatch(expectedHex, receivedHexList) {
  const expected = Buffer.from(expectedHex, 'hex');

  return receivedHexList.some((receivedHex) => {
    const received = Buffer.from(receivedHex, 'hex');

    // `timingSafeEqual` exige buffers de mesmo tamanho; comparar sem vazar
    // timing quando o comprimento difere.
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
  });
}

function verifyWebhookSignature(
  rawBody,
  signatureHeader,
  { secret = process.env.STRIPE_WEBHOOK_SECRET, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS, now = Date.now() } = {},
) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const parsed = parseSignatureHeader(signatureHeader);

  if (!parsed) {
    throw new UnauthorizedError({
      message: 'O header "stripe-signature" está ausente ou malformado.',
      action: 'Envie o header no formato t=timestamp,v1=assinatura.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_HEADER',
    });
  }

  const ageInSeconds = Math.abs(Math.floor(now / 1000) - parsed.timestamp);

  if (ageInSeconds > toleranceSeconds) {
    throw new UnauthorizedError({
      message: 'O timestamp da assinatura do webhook está fora da tolerância.',
      action: 'Verifique o relógio do emissor e reenvie o evento.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:TIMESTAMP_OUT_OF_TOLERANCE',
    });
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(`${parsed.timestamp}.${rawBody}`).digest('hex');

  if (!signaturesMatch(expectedHex, parsed.signatures)) {
    throw new UnauthorizedError({
      message: 'A assinatura do webhook do Stripe é inválida.',
      action: 'Verifique o segredo configurado e se o corpo não foi alterado.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_SIGNATURE',
    });
  }
}

export { resolveApiBaseUrl, signWebhookPayload, verifyWebhookSignature };
export default Object.freeze({ resolveApiBaseUrl, signWebhookPayload, verifyWebhookSignature });

import crypto from 'node:crypto';

import { ServiceError, UnauthorizedError, ValidationError } from 'errors';
import entitlement from 'models/entitlement.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

// Gateways reais ainda não foram escolhidos (decisão de negócio da Fase 2).
// `dev` simula a contratação localmente e o webhook assinado é a interface
// estável para quando um gateway for plugado.
const SUPPORTED_PROVIDERS = new Set(['dev']);

const WEBHOOK_SIGNATURE_HEADER = 'x-tabnews-signature';

function getWebhookSecret() {
  return process.env.BILLING_WEBHOOK_SECRET;
}

function signWebhookPayload(rawBody, secret = getWebhookSecret()) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook de cobrança não está configurado.',
      action: 'Defina "BILLING_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'MODEL:BILLING:SIGN_WEBHOOK_PAYLOAD:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

function verifyWebhookSignature(rawBody, signature) {
  const expected = signWebhookPayload(rawBody);
  const receivedHex = typeof signature === 'string' ? signature.replace(/^sha256=/, '') : '';
  const expectedHex = expected.replace(/^sha256=/, '');

  const received = Buffer.from(receivedHex, 'hex');
  const expectedBuffer = Buffer.from(expectedHex, 'hex');

  if (received.length !== expectedBuffer.length || !crypto.timingSafeEqual(received, expectedBuffer)) {
    throw new UnauthorizedError({
      message: 'A assinatura do webhook de cobrança é inválida.',
      action: 'Verifique o segredo configurado no gateway.',
      errorLocationCode: 'MODEL:BILLING:VERIFY_WEBHOOK_SIGNATURE:INVALID_SIGNATURE',
    });
  }
}

async function createCheckout(currentUser, postedCheckout) {
  // O gate de provider roda antes do validator: o erro 422 do billing é o
  // contrato voltado ao usuário (mensagem acionável); o enum Joi em
  // models/validator.js permanece como defesa em profundidade (SEC-015).
  const provider = postedCheckout?.provider ?? 'dev';

  if (!SUPPORTED_PROVIDERS.has(provider)) {
    throw new ValidationError({
      message: `O gateway de pagamento "${provider}" não está configurado.`,
      action: 'Escolha um gateway de pagamento antes de habilitar a assinatura.',
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:PROVIDER_NOT_SUPPORTED',
      key: 'provider',
      statusCode: 422,
    });
  }

  const cleanValues = validator(postedCheckout, {
    plan: 'required',
    provider: 'optional',
  });

  // O provider `dev` aprova o pagamento na hora (entitlement imediata). Em
  // produção isso significa assinatura paga sem pagamento — SEC-003.
  if (provider === 'dev' && process.env.NODE_ENV === 'production') {
    throw new ServiceError({
      message: 'O provider de desenvolvimento não pode ser usado em produção.',
      action: 'Configure um gateway de pagamento real antes de habilitar a assinatura.',
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:DEV_PROVIDER_IN_PRODUCTION',
      statusCode: 503,
    });
  }

  const providerRef = `${provider}_${crypto.randomUUID()}`;

  // No provider de desenvolvimento o pagamento é considerado aprovado na hora;
  // o fluxo real deve criar a entitlement apenas no webhook `subscription.paid`.
  const { entitlement: entitlementFound } = await entitlement.grant({
    user_id: currentUser.id,
    plan: cleanValues.plan,
    provider,
    provider_ref: providerRef,
  });

  return {
    provider,
    plan: cleanValues.plan,
    provider_ref: providerRef,
    checkout_url: '/assinatura?status=ativa',
    entitlement: entitlementFound,
  };
}

async function processWebhook(payload, options = {}) {
  const cleanValues = validator(
    { billing_webhook: payload },
    {
      billing_webhook: 'required',
    },
  ).billing_webhook;

  if (cleanValues.event_type === 'subscription.refunded' || cleanValues.event_type === 'subscription.canceled') {
    const revoked = await entitlement.revokeByProviderRef(cleanValues.provider, cleanValues.provider_ref, options);

    return {
      event_type: cleanValues.event_type,
      entitlement: revoked,
      duplicated: !revoked,
    };
  }

  await throwIfUserDoesNotExist(cleanValues.user_id);

  const { entitlement: entitlementFound, duplicated } = await entitlement.grant(cleanValues, options);

  return {
    event_type: cleanValues.event_type,
    entitlement: entitlementFound,
    duplicated,
  };
}

async function throwIfUserDoesNotExist(userId) {
  const userFound = await user.findOneById(userId);

  if (!userFound) {
    throw new ValidationError({
      message: 'O usuário informado no webhook não existe.',
      action: 'Verifique o "user_id" enviado pelo gateway.',
      errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:USER_NOT_FOUND',
      key: 'user_id',
      statusCode: 422,
    });
  }
}

export default Object.freeze({
  SUPPORTED_PROVIDERS,
  WEBHOOK_SIGNATURE_HEADER,
  createCheckout,
  processWebhook,
  signWebhookPayload,
  verifyWebhookSignature,
});

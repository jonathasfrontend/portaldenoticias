import crypto from 'node:crypto';

import { ConflictError, NotFoundError, ServiceError, UnauthorizedError, ValidationError } from 'errors';
import logger from 'infra/logger.js';
import {
  createCheckoutSession,
  resolveApiBaseUrl,
  retrieveInvoice,
  retrieveSubscription,
  verifyWebhookSignature as verifyStripeWebhookSignature,
} from 'infra/stripe.js';
import webserver from 'infra/webserver.js';
import entitlement from 'models/entitlement.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

// `dev` simula a contratação localmente e o webhook assinado é a interface
// estável; `stripe` é o gateway real (Task 1/3 em infra/stripe.js).
const SUPPORTED_PROVIDERS = new Set(['dev', 'stripe']);

const STRIPE_PRICE_ENV_BY_PLAN = Object.freeze({
  monthly: 'STRIPE_PRICE_MONTHLY',
  annual: 'STRIPE_PRICE_ANNUAL',
});

function assertStripeCheckoutConfig(plan) {
  const missingVariables = ['STRIPE_SECRET_KEY', STRIPE_PRICE_ENV_BY_PLAN[plan]].filter((name) => !process.env[name]);

  if (missingVariables.length > 0) {
    throw new ServiceError({
      message: 'O gateway Stripe não está configurado neste ambiente.',
      action: `Defina as variáveis ${missingVariables.join(', ')} no ambiente para habilitar o checkout.`,
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:STRIPE_CONFIG_MISSING',
      statusCode: 503,
      context: { missing_variables: missingVariables },
    });
  }
}

function buildStripeIdempotencyKey(userId, plan) {
  // Determinística por usuário/plano/dia UTC: colapsa duplo clique e abas
  // múltiplas antes do webhook (spec §9.3).
  return `checkout:${userId}:${plan}:${new Date().toISOString().slice(0, 10)}`;
}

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

async function createCheckout(currentUser, postedCheckout, options = {}) {
  // O gate de provider roda antes do validator: o erro 422 do billing é o
  // contrato voltado ao usuário (mensagem acionável); o enum Joi em
  // models/validator.js permanece como defesa em profundidade (SEC-015).
  // O default não vive no Joi (`BILLING_PROVIDER` atropelado por `.default`).
  const provider = postedCheckout?.provider ?? process.env.BILLING_PROVIDER ?? 'dev';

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

  // Guarda de assinatura ativa ANTES de qualquer ramo de gateway (spec §9.3).
  const activeEntitlement = await entitlement.findActiveByUserId(currentUser.id, options);

  if (activeEntitlement) {
    throw new ConflictError({
      message: 'Você já possui uma assinatura ativa.',
      action: 'Aguarde a expiração ou cancele a assinatura atual antes de contratar novamente.',
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:ENTITLEMENT_ALREADY_ACTIVE',
    });
  }

  if (provider === 'stripe') {
    assertStripeCheckoutConfig(cleanValues.plan);

    const session = await createCheckoutSession({
      secretKey: process.env.STRIPE_SECRET_KEY,
      priceId: process.env[STRIPE_PRICE_ENV_BY_PLAN[cleanValues.plan]],
      userId: currentUser.id,
      plan: cleanValues.plan,
      successUrl: `${webserver.host}/assinatura?checkout=sucesso`,
      cancelUrl: `${webserver.host}/assinatura?checkout=cancelado`,
      apiBaseUrl: resolveApiBaseUrl(),
      apiVersion: process.env.STRIPE_API_VERSION,
      idempotencyKey: buildStripeIdempotencyKey(currentUser.id, cleanValues.plan),
      fetchImpl: options.fetchImpl,
    });

    // Sem `entitlement` aqui: a concessão acontece só no webhook do gateway.
    return { provider, plan: cleanValues.plan, provider_ref: session.id, checkout_url: session.url };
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

  // Webhook legado `dev` também é bloqueado em produção (SEC-003).
  if (cleanValues.provider === 'dev' && process.env.NODE_ENV === 'production') {
    throw new ServiceError({
      message: 'O webhook do provider de desenvolvimento não pode ser usado em produção.',
      action: 'Configure o webhook do gateway real (Stripe) antes de habilitar em produção.',
      errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:DEV_PROVIDER_IN_PRODUCTION',
      statusCode: 503,
    });
  }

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
  let userFound = null;

  try {
    userFound = await user.findOneById(userId);
  } catch (error) {
    // `user.findOneById` lança `NotFoundError` para usuário inexistente; o
    // contrato do webhook é o 422 abaixo, não o 404 do model.
    if (!(error instanceof NotFoundError)) {
      throw error;
    }
  }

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

const STRIPE_WEBHOOK_HEADER = 'stripe-signature';

function pickFirst(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function extractSubscriptionIdFromInvoice(event) {
  const object = event.data?.object ?? {};

  return pickFirst(object.subscription, object.parent?.subscription_details?.subscription) ?? null;
}

function extractInvoiceMetadata(event) {
  const object = event.data?.object ?? {};

  return (
    pickFirst(
      object.parent?.subscription_details?.metadata,
      object.subscription_details?.metadata,
      object.lines?.data?.[0]?.metadata,
      object.metadata,
    ) ?? null
  );
}

function stripeRetrieveOptions(options = {}) {
  return {
    secretKey: process.env.STRIPE_SECRET_KEY,
    apiBaseUrl: resolveApiBaseUrl(),
    apiVersion: process.env.STRIPE_API_VERSION,
    fetchImpl: options.fetchImpl,
  };
}

// Metadata ruim (produto/conta externa) não é 422: o webhook responde 200
// ignorado com log para não gerar retry storm (spec §8/§9.3).
function cleanStripeMetadata(metadata) {
  try {
    return validator({ user_id: metadata?.user_id, plan: metadata?.plan }, { user_id: 'required', plan: 'required' });
  } catch {
    return null;
  }
}

// Fim de período presente nos dados (item → raiz → linha da fatura); na
// ausência, fallback determinístico por evento (replay não muda nada).
function resolveExpiresAt({ event, subscription, plan }) {
  const object = event.data?.object ?? {};
  const periodEnd = pickFirst(
    subscription?.items?.data?.[0]?.current_period_end,
    subscription?.current_period_end,
    object.lines?.data?.[0]?.period?.end,
  );

  if (periodEnd) {
    return new Date(Number(periodEnd) * 1000);
  }

  const createdAtSeconds = Number(event.created ?? Math.floor(Date.now() / 1000));

  return new Date(createdAtSeconds * 1000 + entitlement.PLAN_DURATION_DAYS[plan] * 86_400_000);
}

function logIgnored(eventType, reason) {
  logger.warn({
    message: 'Webhook Stripe ignorado.',
    payload: { event_type: eventType, reason },
  });
}

async function processStripeWebhook(rawBody, signatureHeader, options = {}) {
  verifyStripeWebhookSignature(rawBody, signatureHeader, options);

  let event;

  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new ValidationError({
      message: 'O corpo do webhook do Stripe não é um JSON válido.',
      action: 'Verifique o payload enviado pelo gateway.',
      errorLocationCode: 'MODEL:BILLING:PROCESS_STRIPE_WEBHOOK:INVALID_JSON',
      key: 'body',
      statusCode: 422,
    });
  }

  if (event.type === 'invoice.paid') {
    return await handleStripeInvoicePaid(event, options);
  }

  if (event.type === 'customer.subscription.deleted') {
    return await handleStripeSubscriptionDeleted(event, options);
  }

  if (event.type === 'charge.refunded') {
    return await handleStripeChargeRefunded(event, options);
  }

  logIgnored(event.type, 'unknown-event');
  return { received: true, ignored: true, event_type: 'ignored' };
}

async function handleStripeInvoicePaid(event, options) {
  const subscriptionId = extractSubscriptionIdFromInvoice(event);

  if (!subscriptionId) {
    logIgnored(event.type, 'not-a-subscription-invoice');
    return { received: true, ignored: true, event_type: event.type, reason: 'not-a-subscription-invoice' };
  }

  let metadata = extractInvoiceMetadata(event);
  let subscription = null;

  if (!metadata?.user_id || !metadata?.plan) {
    subscription = await retrieveSubscription(subscriptionId, stripeRetrieveOptions(options));

    if (!subscription) {
      logIgnored(event.type, 'subscription-not-found');
      return { received: true, ignored: true, event_type: event.type, reason: 'subscription-not-found' };
    }

    if (['canceled', 'incomplete_expired'].includes(subscription.status)) {
      logIgnored(event.type, 'subscription-not-active');
      return { received: true, ignored: true, event_type: event.type, reason: 'subscription-not-active' };
    }

    metadata = pickFirst(subscription.metadata, subscription.items?.data?.[0]?.metadata) ?? null;
  }

  const cleanMetadata = cleanStripeMetadata(metadata);

  if (!cleanMetadata) {
    // Assinatura de outro produto/conta: 200 ignorado evita retry storm.
    logIgnored(event.type, 'metadata-missing');
    return { received: true, ignored: true, event_type: event.type, reason: 'metadata-missing' };
  }

  const cleanValues = validator(
    {
      user_id: cleanMetadata.user_id,
      plan: cleanMetadata.plan,
      provider: 'stripe',
      provider_ref: subscriptionId,
    },
    { user_id: 'required', plan: 'required', provider: 'required', provider_ref: 'required' },
  );

  await throwIfUserDoesNotExist(cleanValues.user_id);

  const { entitlement: entitlementFound, duplicated } = await entitlement.grant(
    {
      ...cleanValues,
      expires_at: resolveExpiresAt({ event, subscription, plan: cleanValues.plan }),
    },
    options,
  );

  return { received: true, event_type: event.type, duplicated, entitlement: entitlementFound };
}

// Tombstone só quando user_id é UUID válido, usuário existe no banco e plan é
// válido (evita violação de FK); fora disso cai no UPDATE por provider_ref.
async function revokeStripeEntitlement({ providerRef, metadata, options }) {
  const userId = metadata?.user_id;
  const plan = metadata?.plan;

  if (userId && ['monthly', 'annual'].includes(plan)) {
    try {
      const cleanValues = validator({ user_id: userId, plan }, { user_id: 'required', plan: 'required' });
      const userFound = await user.findOneById(cleanValues.user_id);

      if (userFound) {
        return entitlement.revokeWithTombstone(
          { provider: 'stripe', provider_ref: providerRef, user_id: cleanValues.user_id, plan: cleanValues.plan },
          options,
        );
      }
    } catch (error) {
      if (!(error instanceof NotFoundError) && !(error instanceof ValidationError)) {
        throw error;
      }
    }
  }

  return entitlement.revokeByProviderRef('stripe', providerRef, options);
}

async function handleStripeSubscriptionDeleted(event, options) {
  const object = event.data?.object ?? {};
  const revoked = await revokeStripeEntitlement({
    providerRef: object.id,
    metadata: object.metadata,
    options,
  });

  return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
}

async function handleStripeChargeRefunded(event, options) {
  const object = event.data?.object ?? {};
  const amount = object.amount ?? 0;
  const amountRefunded = object.amount_refunded ?? 0;
  const isFullRefund = object.refunded === true || amountRefunded >= amount;

  if (!isFullRefund) {
    logIgnored(event.type, 'partial-refund');
    return { received: true, ignored: true, event_type: event.type, reason: 'partial-refund' };
  }

  if (!object.invoice) {
    logIgnored(event.type, 'charge-without-invoice');
    return { received: true, ignored: true, event_type: event.type, reason: 'charge-without-invoice' };
  }

  const invoice = await retrieveInvoice(object.invoice, stripeRetrieveOptions(options));

  if (!invoice) {
    logIgnored(event.type, 'invoice-not-found');
    return { received: true, ignored: true, event_type: event.type, reason: 'invoice-not-found' };
  }

  const subscriptionId = pickFirst(invoice.subscription, invoice.parent?.subscription_details?.subscription);

  if (!subscriptionId) {
    logIgnored(event.type, 'not-a-subscription-refund');
    return { received: true, ignored: true, event_type: event.type, reason: 'not-a-subscription-refund' };
  }

  const subscription = await retrieveSubscription(subscriptionId, stripeRetrieveOptions(options));

  if (!subscription) {
    // 404: revoga apenas por provider_ref (UPDATE).
    const revoked = await entitlement.revokeByProviderRef('stripe', subscriptionId, options);

    return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
  }

  const revoked = await revokeStripeEntitlement({
    providerRef: subscriptionId,
    metadata: pickFirst(subscription.metadata, subscription.items?.data?.[0]?.metadata),
    options,
  });

  return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
}

export default Object.freeze({
  STRIPE_WEBHOOK_HEADER,
  SUPPORTED_PROVIDERS,
  WEBHOOK_SIGNATURE_HEADER,
  createCheckout,
  processStripeWebhook,
  processWebhook,
  signWebhookPayload,
  verifyWebhookSignature,
});

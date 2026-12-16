#!/usr/bin/env node
/* eslint-disable no-console */
import crypto from 'node:crypto';

// Uso (com envs do .env carregadas):
//   node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs invoice.paid \
//     --subscription sub_local_1 --user-id <uuid> --plan monthly [--expires-at 2027-01-14T00:00:00Z] [--url http://localhost:3000]
//   node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs customer.subscription.deleted \
//     --subscription sub_local_1 [--user-id <uuid> --plan monthly] [--url http://localhost:3000]

const args = process.argv.slice(2);
const mode = args[0];
const flags = {};

for (let index = 1; index < args.length; index += 2) {
  flags[args[index].replace(/^--/, '').replaceAll('-', '_')] = args[index + 1];
}

const USAGE = [
  'Uso: node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs <modo> [flags]',
  'Modos: invoice.paid | customer.subscription.deleted',
  'Flags: --subscription <id> --user-id <uuid> --plan monthly|annual --expires-at <ISO> --url <base> --help',
].join('\n');

if (!mode || args.includes('--help')) {
  console.log(USAGE);
  process.exit(args.includes('--help') ? 0 : 1);
}

const secret = process.env.STRIPE_WEBHOOK_SECRET;

if (!secret) {
  console.error('STRIPE_WEBHOOK_SECRET não definido no ambiente.');
  process.exit(1);
}

const baseUrl = flags.url ?? 'http://localhost:3000';
const now = Math.floor(Date.now() / 1000);
let event;

if (mode === 'invoice.paid') {
  const periodEnd = flags.expires_at ? Math.floor(new Date(flags.expires_at).getTime() / 1000) : now + 30 * 86_400;

  event = {
    id: `evt_sim_${crypto.randomUUID()}`,
    type: mode,
    created: now,
    data: {
      object: {
        subscription: flags.subscription,
        parent: { subscription_details: { metadata: { user_id: flags.user_id, plan: flags.plan ?? 'monthly' } } },
        lines: { data: [{ period: { end: periodEnd } }] },
      },
    },
  };
} else if (mode === 'customer.subscription.deleted') {
  const metadata = flags.user_id ? { user_id: flags.user_id, plan: flags.plan ?? 'monthly' } : undefined;

  event = {
    id: `evt_sim_${crypto.randomUUID()}`,
    type: mode,
    created: now,
    data: { object: { id: flags.subscription, ...(metadata ? { metadata } : {}) } },
  };
} else {
  console.error(`Modo desconhecido: ${mode}\n${USAGE}`);
  process.exit(1);
}

const rawBody = JSON.stringify(event);
const signature = crypto.createHmac('sha256', secret).update(`${now}.${rawBody}`).digest('hex');

const response = await fetch(`${baseUrl}/api/v1/billing/webhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${now},v1=${signature}` },
  body: rawBody,
});

const responseBody = await response.text();

console.log(`status: ${response.status}`);
console.log(responseBody);

process.exit(response.ok ? 0 : 1);

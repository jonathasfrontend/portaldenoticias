import dotenv from 'dotenv';
import { expand } from 'dotenv-expand';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const mailcatcher = args.includes('--mailcatcher');
const cmdIndex = args.findIndex((a) => a === '--');
if (cmdIndex === -1 || !args[cmdIndex + 1]) {
  console.error('Uso: node infra/scripts/with-local-db.mjs [--mailcatcher] -- <comando> [args...]');
  process.exit(1);
}

for (const file of ['.env', '.env.local', '.env.development.local']) {
  const full = path.join(root, file);
  if (fs.existsSync(full)) expand(dotenv.config({ path: full, override: true }));
}

const required = ['POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_HOST', 'POSTGRES_PORT', 'POSTGRES_DB'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Variǭveis locais ausentes: ${missing.join(', ')}`);
  process.exit(1);
}

const env = { ...process.env };
env.DATABASE_URL = `postgres://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT}/${process.env.POSTGRES_DB}`;

if (mailcatcher) {
  env.EMAIL_SMTP_HOST = process.env.EMAIL_SMTP_HOST || 'localhost';
  env.EMAIL_SMTP_PORT = process.env.EMAIL_SMTP_PORT || '1025';
  env.EMAIL_HTTP_HOST = process.env.EMAIL_HTTP_HOST || 'localhost';
  env.EMAIL_HTTP_PORT = process.env.EMAIL_HTTP_PORT || '1080';
}

const [command, ...commandArgs] = args.slice(cmdIndex + 1);
const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: true, env });
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);

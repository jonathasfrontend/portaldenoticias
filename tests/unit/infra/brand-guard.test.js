import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const allow = [
  'LICENSE',
  'docs/prd/PLAN.md',
  'package-lock.json',
  'docs/superpowers/',
  '.git/',
  '.superpowers/',
  '.playwright-mcp/',
  'docs/audit/',
  'docs/relatorio-final-portal-noticias.md',
  'public/museu/',
  'memory/',
  '.env',
  '.env.example',
];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = full.replace(root + path.sep, '').replaceAll('\\', '/');
    if (allow.some((a) => rel.startsWith(a) || rel === a)) continue;
    if (entry.isDirectory()) {
      if (['node_modules', '.next', '.git', '.swc'].includes(entry.name)) continue;
      out.push(...walk(full));
    } else if (/\.(js|jsx|mjs|ts|tsx|json|md|yml|yaml|svg|html)$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

describe('brand guard', () => {
  test('nǜo contǸm TabNews/tabnews.com.br fora da allowlist', () => {
    const offenders = [];
    for (const rel of walk(root)) {
      if (rel === 'tests/unit/infra/brand-guard.test.js') continue;
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      const stripped = text
        .replace(/@tabnews\\\/[a-z0-9-]+/g, '')
        .replace(/@tabnews\/[a-z0-9-]+/g, '')
        .replace(/filipedeschamps\/tabnews\.com\.br/g, '');
      if (/tabnews\.com\.br|TabNews/i.test(stripped)) offenders.push(rel);
    }
    expect(offenders).toStrictEqual([]);
  });
});

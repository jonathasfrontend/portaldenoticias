import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../../..');

function walk(dir, exts = new Set(['.js', '.jsx'])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

function rel(file) {
  return path.relative(root, file).replaceAll('\\', '/');
}

const pageFiles = walk(path.join(root, 'pages')).filter((f) => !rel(f).startsWith('pages/api/'));
const testFiles = walk(path.join(root, 'tests')).filter((f) => {
  const r = rel(f);
  return r !== 'tests/unit/styles/migration-guard.test.js';
});

describe('migration guard (final cutover)', () => {
  it('nao ha imports/residuos de Primer/@tabnews/ui/react-icons em pages/ (exceto api)', () => {
    const offenders = [];
    for (const file of pageFiles) {
      const source = fs.readFileSync(file, 'utf8');
      if (/@primer\/react|@tabnews\/ui|@primer\/octicons|react-icons/.test(source) || /\bsx\s*=/.test(source)) {
        offenders.push(rel(file));
      }
    }
    expect(offenders).toStrictEqual([]);
  });

  it('nao ha imports/residuos de Primer/@tabnews/ui/react-icons em tests/ (exceto este guard)', () => {
    const offenders = [];
    for (const file of testFiles) {
      const source = fs.readFileSync(file, 'utf8');
      if (/@primer\/react|@tabnews\/ui|@primer\/octicons|react-icons/.test(source) || /\bsx\s*=/.test(source)) {
        offenders.push(rel(file));
      }
    }
    expect(offenders).toStrictEqual([]);
  });

  it('package.json nao lista deps de UI legada', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    const forbidden = ['@tabnews/ui', '@primer/react', 'styled-components', 'react-icons'];
    const present = forbidden.filter((name) => allDeps[name]);
    expect(present).toStrictEqual([]);
  });

  it('next.config.js nao usa compiler.styledComponents', () => {
    const source = fs.readFileSync(path.join(root, 'next.config.js'), 'utf8');
    expect(source).not.toMatch(/styledComponents/);
  });
});

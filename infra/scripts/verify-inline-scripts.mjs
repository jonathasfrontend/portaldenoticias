/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXECUTABLE_SCRIPT_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);

function normalizeScriptType(typeValue) {
  if (!typeValue) return '';
  return typeValue.split(';', 1)[0].trim().toLowerCase();
}

export function extractInlineExecutableScripts(html) {
  const scripts = [];
  const scriptTagRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;

  while ((match = scriptTagRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const content = match[2] || '';

    if (/\bsrc\s*=/i.test(attrs)) continue;

    const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const typeValue = typeMatch ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3] ?? '') : '';
    const normalizedType = normalizeScriptType(typeValue);

    if (!EXECUTABLE_SCRIPT_TYPES.has(normalizedType)) continue;

    scripts.push(content);
  }

  return scripts;
}

export function extractCspScriptHash(source) {
  const scriptSrcMatch = source.match(/'script-src'\s*:\s*\[([\s\S]*?)\]/);
  if (!scriptSrcMatch) {
    throw new Error("Diretiva 'script-src' não encontrada em next.config.js.");
  }

  const hashMatch = scriptSrcMatch[1].match(/'(sha256-[A-Za-z0-9+/=]+)'/);
  if (!hashMatch) {
    throw new Error("Nenhum hash sha256 encontrado em 'script-src'.");
  }

  return hashMatch[1];
}

function walkHtmlFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkHtmlFiles(fullPath));
      continue;
    }

    if (!entry.isFile()) continue;
    if (!entry.name.endsWith('.html')) continue;
    if (entry.name.startsWith('_document') || entry.name.startsWith('_app')) continue;

    files.push(fullPath);
  }

  return files.sort();
}

function sha256Base64(content) {
  return `sha256-${createHash('sha256').update(content).digest('base64')}`;
}

export function verifyBuiltPages({ pagesDir, nextConfigPath }) {
  if (!fs.existsSync(pagesDir)) {
    throw new Error(`Diretório de páginas não encontrado: ${pagesDir}`);
  }

  const htmlFiles = walkHtmlFiles(pagesDir);
  if (htmlFiles.length === 0) {
    throw new Error(`Nenhuma página HTML encontrada em ${pagesDir}`);
  }

  const nextConfigSource = fs.readFileSync(nextConfigPath, 'utf8');
  const expectedHash = extractCspScriptHash(nextConfigSource);

  const contents = [];
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    const executableScripts = extractInlineExecutableScripts(html);

    if (executableScripts.length !== 1) {
      throw new Error(
        `${path.relative(process.cwd(), file)}: esperado 1 script inline executável, encontrado ${executableScripts.length}.`,
      );
    }

    contents.push(executableScripts[0]);
  }

  const uniqueContents = [...new Set(contents)];
  if (uniqueContents.length !== 1) {
    throw new Error(`Conteúdo do script inline diverge entre páginas (${uniqueContents.length} variantes).`);
  }

  const actualHash = sha256Base64(uniqueContents[0]);
  if (actualHash !== expectedHash) {
    throw new Error(`Hash do script inline não confere. Esperado ${expectedHash}, obtido ${actualHash}.`);
  }

  return { pageCount: htmlFiles.length, hash: actualHash };
}

function isCliEntry() {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isCliEntry()) {
  try {
    const pagesDir = path.resolve(process.cwd(), '.next/server/pages');
    const nextConfigPath = path.resolve(process.cwd(), 'next.config.js');
    const { pageCount, hash } = verifyBuiltPages({ pagesDir, nextConfigPath });
    console.log(`OK: ${pageCount} páginas, 1 script inline idêntico, ${hash}`);
  } catch (error) {
    console.error(`ERRO: ${error.message}`);
    process.exit(1);
  }
}

import { transformSync } from 'esbuild';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Resolve + load hooks para o worker standalone (`npm run worker`). O Node
// puro não lê o `baseUrl` do `jsconfig.json` que o Next e o Vitest usam, e o
// código do projeto importa com caminho sem extensão (`models/prestige`),
// por diretório (`models/transactional`) e com JSX (`*.jsx` do react-email).
// Este hook replica o comportamento do bundler: candidato cru → `.js` →
// `.jsx` → diretório/index.js, e transforma JSX com o esbuild já presente.
const PROJECT_PREFIXES = ['errors/', 'infra/', 'models/', 'queries/', 'jobs/', 'constants/'];
const RESOLVE_EXTENSIONS = ['.js', '.jsx'];

function resolveToFile(baseDirectoryUrl, specifier) {
  const direct = new URL(specifier, baseDirectoryUrl);
  const directPath = fileURLToPath(direct);

  if (existsSync(directPath)) {
    if (statSync(directPath).isDirectory()) {
      const asIndex = new URL(`${specifier.endsWith('/') ? specifier : `${specifier}/`}index.js`, baseDirectoryUrl);

      return existsSync(fileURLToPath(asIndex)) ? asIndex : null;
    }

    return direct;
  }

  for (const extension of RESOLVE_EXTENSIONS) {
    const withExtension = new URL(`${specifier}${extension}`, baseDirectoryUrl);

    if (existsSync(fileURLToPath(withExtension))) {
      return withExtension;
    }
  }

  return null;
}

export function resolve(specifier, context, next) {
  if (specifier === 'errors') {
    return next(pathToFileURL(fileURLToPath(new URL('../errors/index.js', import.meta.url))).href, context);
  }

  const isProjectSpecifier = PROJECT_PREFIXES.some((prefix) => specifier.startsWith(prefix));
  const isRelative = specifier.startsWith('./') || specifier.startsWith('../');

  if (isProjectSpecifier || isRelative) {
    // Prefixos do projeto resolvem a partir do root; relativos, a partir do
    // módulo importador (inclui arquivos já mapeados por este hook).
    const base = isProjectSpecifier ? new URL('../', import.meta.url) : context.parentURL;
    const resolved = resolveToFile(base, specifier);

    if (resolved) {
      return next(resolved.href, context);
    }
  }

  return next(specifier, context);
}

// JSX não é JavaScript: transformar em ESM antes de o Node parsear. O hook
// precisa ser `load` async do mesmo pipeline do `register()` — `registerHooks`
// (sync, main thread) não se aplica à thread worker dos hooks async.
export function load(url, context, next) {
  if (url.endsWith('.jsx')) {
    const source = readFileSync(fileURLToPath(url), 'utf8');
    const { code } = transformSync(source, { loader: 'jsx', jsx: 'automatic', format: 'esm' });

    return { format: 'module', source: code, shortCircuit: true };
  }

  return next(url, context);
}

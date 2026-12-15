/* eslint-disable no-console */
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * Baseline de Lighthouse contra o servidor local (`next start`).
 *
 * Roda uma única execução por combinação de URL × preset (home e matéria,
 * mobile e desktop), grava o LHR completo em `docs/audit/lighthouse/<slug>.json`
 * e regenera o resumo em `docs/audit/10_LIGHTHOUSE_BASELINE.md`.
 *
 * Env:
 * - LH_BASE_URL: origem do servidor (default http://localhost:3000)
 * - LH_ARTICLE_PATH: caminho da matéria (ex.: /usuario/slug). Sem env, usa a
 *   primeira raiz publicada do banco local (container postgres-dev).
 * - CHROME_PATH: caminho do executável do navegador; sem env, tenta os caminhos
 *   padrão do Chrome e do Edge no Windows.
 *
 * IMPORTANTE: nunca roda migration:run nem services:seed — só lê o banco local.
 */

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const outputDir = path.join(rootDir, 'docs', 'audit', 'lighthouse');
const markdownPath = path.join(rootDir, 'docs', 'audit', '10_LIGHTHOUSE_BASELINE.md');

const CATEGORY_LABELS = {
  performance: 'Performance',
  accessibility: 'Acessibilidade',
  'best-practices': 'Best Practices',
  seo: 'SEO',
};

const CATEGORIES = Object.keys(CATEGORY_LABELS);

// Preset mobile: emulação de dispositivo (mesmos valores do preset padrão do
// Lighthouse). Throttling: omitido = método padrão `simulate`.
const MOBILE_SETTINGS = {
  formFactor: 'mobile',
  screenEmulation: {
    mobile: true,
    width: 412,
    height: 823,
    deviceScaleFactor: 1.75,
    disabled: false,
  },
};

// Preset desktop: espelha lighthouse/core/config/desktop-config.js
// (constants.throttling.desktopDense4G + userAgents.desktop), pois a API
// programática não aplica o preset desktop sozinha.
const DESKTOP_SETTINGS = {
  formFactor: 'desktop',
  screenEmulation: {
    mobile: false,
    width: 1350,
    height: 940,
    deviceScaleFactor: 1,
    disabled: false,
  },
  throttling: {
    rttMs: 40,
    throughputKbps: 10 * 1024,
    cpuSlowdownMultiplier: 1,
    requestLatencyMs: 0,
    downloadThroughputKbps: 0,
    uploadThroughputKbps: 0,
  },
  emulatedUserAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
};

const PRESETS = {
  mobile: MOBILE_SETTINGS,
  desktop: DESKTOP_SETTINGS,
};

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  const tried = [];

  for (const candidate of BROWSER_CANDIDATES) {
    if (!candidate) {
      continue;
    }

    tried.push(candidate);

    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    [
      'Nenhum navegador encontrado para o Lighthouse.',
      `Caminhos testados: ${tried.join(' | ')}`,
      'Defina a variável de ambiente CHROME_PATH apontando para o executável do Chrome ou Edge e rode novamente.',
    ].join('\n'),
  );
}

function getChromeVersion(chromePath) {
  try {
    return execFileSync(chromePath, ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    return 'versão desconhecida';
  }
}

async function checkServer(baseUrl) {
  const statusUrl = `${baseUrl}/status`;

  try {
    const response = await fetch(statusUrl);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
  } catch (error) {
    throw new Error(
      [
        `O servidor local não respondeu em ${statusUrl} (${error.message}).`,
        'Suba o build de produção com `npm run build` + `npm run start` antes de rodar o baseline.',
      ].join('\n'),
    );
  }
}

// Primeira raiz publicada do banco LOCAL (container postgres-dev). Nunca toca
// no Neon e não escreve nada no banco: se não houver matéria, falha com
// instrução clara em vez de criar conteúdo.
function findArticlePathFromLocalDb() {
  const query = [
    "select u.username || '/' || c.slug",
    'from contents c',
    'join users u on u.id = c.owner_id',
    "where c.parent_id is null and c.status = 'published' and c.deleted_at is null",
    'order by c.published_at desc',
    'limit 1;',
  ].join(' ');

  let stdout = '';

  try {
    stdout = execFileSync(
      'docker',
      ['exec', 'postgres-dev', 'psql', '-U', 'postgres', '-d', 'postgres_dev', '-t', '-A', '-c', query],
      { encoding: 'utf8' },
    );
  } catch (error) {
    throw new Error(
      [
        'Não foi possível consultar o banco local (container postgres-dev) para achar a matéria.',
        `Detalhe: ${error.message}`,
        'Alternativa: defina LH_ARTICLE_PATH=/usuario/slug para medir uma URL específica.',
      ].join('\n'),
    );
  }

  const articlePath = stdout.trim();

  if (!articlePath) {
    throw new Error(
      [
        'Nenhuma matéria publicada encontrada no banco local para medir.',
        'Crie um conteúdo publicado no ambiente local ou defina LH_ARTICLE_PATH=/usuario/slug.',
      ].join('\n'),
    );
  }

  return `/${articlePath.replace(/^\/+/, '')}`;
}

function resolveUrls() {
  const baseUrl = (process.env.LH_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const articlePath = process.env.LH_ARTICLE_PATH
    ? `/${process.env.LH_ARTICLE_PATH.replace(/^\/+/, '')}`
    : findArticlePathFromLocalDb();

  return {
    home: `${baseUrl}/`,
    article: `${baseUrl}${articlePath}`,
    articlePath,
  };
}

async function runLighthouse(url, presetName) {
  const chromePath = findBrowser();
  const chrome = await launch({ chromePath, chromeFlags: ['--headless=new'] });

  try {
    const result = await lighthouse(url, {
      port: chrome.port,
      onlyCategories: CATEGORIES,
      logLevel: 'error',
      ...PRESETS[presetName],
    });

    if (!result?.lhr) {
      throw new Error('o Lighthouse não retornou o relatório (lhr)');
    }

    return result.lhr;
  } finally {
    await chrome.kill();
  }
}

function formatScore(lhr, category) {
  const score = lhr.categories?.[category]?.score;

  return score === null || score === undefined ? 'n/d' : String(Math.round(score * 100));
}

function buildMarkdown({ urls, results, chromePath, chromeVersion }) {
  const now = new Date();
  let gitSha = 'desconhecido';

  try {
    gitSha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    // fora de um repositório git: mantém o marcador
  }

  const rows = results
    .map(
      ({ url, preset, lhr }) =>
        `| \`${url.replace(urls.home, '/')}\` | ${preset} | ${formatScore(lhr, 'performance')} | ${formatScore(
          lhr,
          'accessibility',
        )} | ${formatScore(lhr, 'best-practices')} | ${formatScore(lhr, 'seo')} |`,
    )
    .join('\n');

  return [
    '# 10 — Baseline de Lighthouse',
    '',
    `- **Data da medição:** ${now.toISOString()} (horário local: ${now.toLocaleString('pt-BR')})`,
    `- **Build:** git \`${gitSha}\` (branch \`fase-2\`), build de produção servido por \`next start\``,
    `- **Ferramenta:** lighthouse@${require('lighthouse/package.json').version} + chrome-launcher@${
      require('chrome-launcher/package.json').version
    } (API programática)`,
    `- **Navegador:** \`${chromePath}\` — ${chromeVersion}`,
    `- **URLs medidas:** home \`/\` e matéria \`${urls.articlePath}\``,
    '',
    `## Resultados (0–100)`,
    '',
    '| URL | Preset | Performance | Acessibilidade | Best Practices | SEO |',
    '| --- | --- | --- | --- | --- | --- |',
    rows,
    '',
    '## Observações',
    '',
    '- **Throttling simulado** (método padrão `simulate` do Lighthouse): no preset mobile são emulados um dispositivo',
    '  412×823 (DPR 1.75), rede lenta e CPU reduzida; no preset desktop são usados os valores padrão do próprio',
    '  Lighthouse (desktop-config: RTT 40 ms, 10 Mbps, CPU ×1, janela 1350×940).',
    '- **Máquina local (Windows, ~8 GB RAM)** com o próprio servidor Next.js rodando na mesma máquina: **os números',
    '  são específicos desta máquina**, do Chrome instalado e do build medido. Não são comparáveis entre máquinas,',
    '  CI ou produção.',
    '- **Baseline sem metas (design §8):** este documento registra o ponto de partida para detectar regressões',
    '  grandes entre medições futuras no mesmo ambiente; não define metas de score.',
    '- Uma única execução por URL × preset, sem repetições. Cada execução sobe um Chrome headless próprio',
    '  (`--headless=new`) via chrome-launcher.',
    `- Matéria obtida do banco local (container \`postgres-dev\`, primeira raiz publicada${
      process.env.LH_ARTICLE_PATH ? ' ou definida em LH_ARTICLE_PATH' : ''
    }).`,
    '- Relatórios completos (LHR) em `docs/audit/lighthouse/<slug>.json`.',
    '',
  ].join('\n');
}

(async () => {
  const chromePath = findBrowser();
  const chromeVersion = getChromeVersion(chromePath);
  const urls = resolveUrls();

  console.log(`> Baseline Lighthouse contra ${urls.home} (matéria: ${urls.articlePath})`);
  await checkServer(urls.home.replace(/\/$/, ''));

  const runs = [
    { slug: 'home-mobile', url: urls.home, preset: 'mobile' },
    { slug: 'home-desktop', url: urls.home, preset: 'desktop' },
    { slug: 'artigo-mobile', url: urls.article, preset: 'mobile' },
    { slug: 'artigo-desktop', url: urls.article, preset: 'desktop' },
  ];

  mkdirSync(outputDir, { recursive: true });

  const results = [];

  for (const run of runs) {
    console.log(`> Rodando ${run.slug} (${run.preset}) contra ${run.url} ...`);
    const lhr = await runLighthouse(run.url, run.preset);
    const jsonPath = path.join(outputDir, `${run.slug}.json`);

    writeFileSync(jsonPath, JSON.stringify(lhr, null, 2));
    console.log(
      `> ${run.slug}: ${CATEGORIES.map((category) => `${CATEGORY_LABELS[category]} ${formatScore(lhr, category)}`).join(
        ' | ',
      )} -> ${path.relative(rootDir, jsonPath)}`,
    );

    results.push({ ...run, lhr });
  }

  const markdown = buildMarkdown({ urls, results, chromePath, chromeVersion });
  writeFileSync(markdownPath, markdown);
  console.log(`> Resumo: ${path.relative(rootDir, markdownPath)}`);
})();

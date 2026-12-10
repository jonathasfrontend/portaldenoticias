import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import orchestrator from 'tests/orchestrator.js';

// Fase 3, Item 4 — auditoria de acessibilidade (WCAG 2.2 AA). axe-core roda
// sobre o HTML SSR das 4 telas do aceite (home, matéria, editor, painel).
// Limitação declarada: jsdom não computa contraste de cor real (a regra
// `color-contrast` volta como "incomplete", nunca como violation) e não
// renderiza conteúdo client-side — a varredura completa com browser real
// (Lighthouse/axe devtools) e o teste manual de teclado no editor seguem
// como passo operacional da auditoria.
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

async function getSeriousViolations(path, html) {
  const dom = new JSDOM(html, {
    url: `${orchestrator.webserverUrl}${path}`,
    // Sem `runScripts` o jsdom não expõe `window.eval` utilizável.
    runScripts: 'outside-only',
    // axe tenta `canvas.getContext` na regra de contraste; jsdom não
    // implementa canvas e cada tentativa vira ruído no stderr. A limitação
    // (contraste não auditável sem browser real) já está declarada acima.
    virtualConsole: new VirtualConsole(),
  });
  const { window } = dom;

  window.eval(axeSource);

  const results = await window.axe.run(window.document.documentElement, {
    resultTypes: ['violations'],
  });

  return Array.from(results.violations)
    .filter((violation) => ['critical', 'serious'].includes(violation.impact))
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
}

describe('acessibilidade (axe-core, WCAG 2.2 AA)', () => {
  test('home sem violações critical/serious', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/`);
    const html = await response.text();

    const seriousViolations = await getSeriousViolations('/', html);

    expect(seriousViolations).toStrictEqual([]);
  });

  test('matéria publicada sem violações critical/serious', async () => {
    const owner = await orchestrator.createUser();
    const article = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Matéria auditada por axe',
      body: 'Corpo da matéria com três parágrafos.\n\nSegundo parágrafo.\n\nTerceiro parágrafo.',
      status: 'published',
      // Slug único: o cache ISR do Next sobrevive ao dropAllTables.
      slug: `materia-axe-${Math.random().toString(36).slice(2, 8)}`,
    });

    const response = await fetch(`${orchestrator.webserverUrl}/${owner.username}/${article.slug}`);
    const html = await response.text();

    expect(response.status).toBe(200);

    const seriousViolations = await getSeriousViolations(`/${owner.username}/${article.slug}`, html);

    expect(seriousViolations).toStrictEqual([]);
  });

  test('editor (/publicar) sem violações critical/serious', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/publicar`);
    const html = await response.text();

    expect(response.status).toBe(200);

    const seriousViolations = await getSeriousViolations('/publicar', html);

    expect(seriousViolations).toStrictEqual([]);
  });

  test('painel (/painel) sem violações critical/serious', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/painel`);
    const html = await response.text();

    expect(response.status).toBe(200);

    const seriousViolations = await getSeriousViolations('/painel', html);

    expect(seriousViolations).toStrictEqual([]);
  });
});

import content from 'models/content.js';
import section from 'models/section.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('página /editoria/[slug]', () => {
  test('lista somente conteúdos da editoria e renderiza o SectionNav', async () => {
    // Slug único por execução: o cache ISR do Next sobrevive ao
    // dropAllTables e serviria HTML stale de outra rodada de testes.
    const slug = `economia-${Math.random().toString(36).slice(2, 8)}`;
    const owner = await orchestrator.createUser();
    const economia = await section.create({ slug, name: 'Economia', position: 1 });
    await section.create({ slug: 'tecnologia', name: 'Tecnologia', position: 2 });

    const esperado = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Inflação desacelera no mês',
      body: 'Corpo da matéria de economia.',
      status: 'published',
    });
    await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Lançamento de framework',
      body: 'Corpo da matéria de tecnologia.',
      status: 'published',
    });

    await content.update(esperado.id, { section_id: economia.id });

    const response = await fetch(`${orchestrator.webserverUrl}/editoria/${slug}`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('Inflação desacelera no mês');
    expect(html).not.toContain('Lançamento de framework');
  });
});

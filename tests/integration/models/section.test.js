import content from 'models/content.js';
import section from 'models/section.js';
import tag from 'models/tag.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('models/section', () => {
  test('filtra conteúdos pela editoria e mantém conteúdo sem editoria publicável', async () => {
    const owner = await orchestrator.createUser();
    const economia = await section.create({ slug: 'economia', name: 'Economia', position: 1 });
    const tecnologia = await section.create({ slug: 'tecnologia', name: 'Tecnologia', position: 2 });

    const inEconomia = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Juros sobem',
      body: 'Texto sobre juros.',
      status: 'published',
    });
    const inTecnologia = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Nova linguagem',
      body: 'Texto sobre tecnologia.',
      status: 'published',
    });
    const semEditoria = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Sem editoria',
      body: 'Texto sem editoria.',
      status: 'published',
    });

    await content.update(inEconomia.id, { section_id: economia.id });
    await content.update(inTecnologia.id, { section_id: tecnologia.id });

    const found = await section.findOneBySlug('economia');
    const results = await content.findAll({
      where: { section_id: found.id, status: 'published', parent_id: null },
    });

    expect(found).toStrictEqual(expect.objectContaining({ id: economia.id, slug: 'economia' }));
    expect(results.map((row) => row.id)).toStrictEqual([inEconomia.id]);

    const allPublished = await content.findAll({
      where: { status: 'published', parent_id: null },
    });

    expect(allPublished.map((row) => row.id).sort()).toStrictEqual(
      [inEconomia.id, inTecnologia.id, semEditoria.id].sort(),
    );
  });
});

describe('models/tag', () => {
  test('filtra conteúdos pela tag', async () => {
    const owner = await orchestrator.createUser();
    const tagObject = await tag.create({ slug: 'juros', name: 'Juros' });

    const tagged = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Conteúdo com tag',
      body: 'Texto com tag.',
      status: 'published',
    });
    await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Conteúdo sem tag',
      body: 'Texto sem tag.',
      status: 'published',
    });

    await tag.addContent(tagged.id, tagObject.id);

    const results = await content.findAll({
      where: { tag_id: tagObject.id, status: 'published', parent_id: null },
    });

    expect(results.map((row) => row.id)).toStrictEqual([tagged.id]);
  });
});

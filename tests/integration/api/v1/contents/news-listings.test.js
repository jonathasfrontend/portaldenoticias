import content from 'models/content.js';
import section from 'models/section.js';
import tag from 'models/tag.js';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('type: news nas listagens públicas', () => {
  test('matéria editorial aparece na API, editoria, tag, RSS e perfil', async () => {
    // Slugs únicos por execução: o cache ISR do Next sobrevive ao
    // dropAllTables e serviria HTML stale de outra rodada de testes.
    const uniqueSuffix = Math.random().toString(36).slice(2, 8);
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const economia = await section.create({ slug: `economia-${uniqueSuffix}`, name: 'Economia', position: 1 });
    const contexto = await tag.create({ slug: `contexto-${uniqueSuffix}`, name: 'Contexto' });

    const { response: createResponse, responseBody: created } = await requestBuilder.post({
      title: 'Matéria editorial listada',
      body: 'Corpo da matéria editorial.',
      status: 'published',
      type: 'news',
      kind: 'news',
      section_id: economia.id,
    });

    expect(createResponse.status).toBe(201);
    await tag.addContent(created.id, contexto.id);

    const listResponse = await requestBuilder.get('?strategy=new');
    expect(listResponse.responseBody.map((row) => row.id)).toContain(created.id);

    const editoriaResponse = await fetch(`${orchestrator.webserverUrl}/editoria/economia-${uniqueSuffix}`);
    const editoriaHtml = await editoriaResponse.text();
    expect(editoriaResponse.status).toBe(200);
    expect(editoriaHtml).toContain('Matéria editorial listada');

    const tagResponse = await fetch(`${orchestrator.webserverUrl}/tag/contexto-${uniqueSuffix}`);
    const tagHtml = await tagResponse.text();
    expect(tagResponse.status).toBe(200);
    expect(tagHtml).toContain('Matéria editorial listada');

    const rssResponse = await fetch(`${orchestrator.webserverUrl}/recentes/rss`);
    const rssXml = await rssResponse.text();
    expect(rssResponse.status).toBe(200);
    expect(rssXml).toContain('Matéria editorial listada');

    const profileResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/conteudos/1`);
    const profileHtml = await profileResponse.text();
    expect(profileResponse.status).toBe(200);
    expect(profileHtml).toContain('Matéria editorial listada');

    // A editoria continua ocultando classificados (type: 'ad'). O ad exige
    // saldo de TabCash (updateTabCashBalance cobra 100 por anúncio).
    await orchestrator.createBalance({
      balanceType: 'user:tabcash',
      recipientId: user.id,
      amount: 100,
      originatorType: 'orchestrator',
      originatorId: user.id,
    });

    const ad = await content.create({
      id: crypto.randomUUID(),
      owner_id: user.id,
      title: 'Classificado fora da editoria',
      body: 'Corpo do classificado.',
      status: 'published',
      type: 'ad',
      source_url: 'https://example.com/anuncio',
    });
    await content.update(ad.id, { section_id: economia.id });

    const editoriaHtmlDepois = await (await fetch(`${orchestrator.webserverUrl}/editoria/economia`)).text();
    expect(editoriaHtmlDepois).not.toContain('Classificado fora da editoria');
  });
});

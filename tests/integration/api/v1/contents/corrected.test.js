import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('Conteúdo corrigido continua público', () => {
  test('PATCH para corrected mantém página, API, lista e correções acessíveis', async () => {
    const builder = new RequestBuilder('/api/v1/contents');
    const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria corrigida segue no ar',
      body: 'Corpo visível mesmo após a correção.',
      status: 'published',
      type: 'news',
    });

    const patch = await builder.patch(`/${user.username}/${contentObject.slug}`, { status: 'corrected' });

    expect(patch.response.status).toBe(200);
    expect(patch.responseBody.status).toBe('corrected');

    const anonymous = new RequestBuilder('/api/v1/contents');

    const api = await anonymous.get(`/${user.username}/${contentObject.slug}`);
    expect(api.response.status).toBe(200);
    expect(api.responseBody.body).toContain('Corpo visível mesmo após a correção.');

    const list = await anonymous.get(`/${user.username}?strategy=new&per_page=30`);
    expect(list.response.status).toBe(200);
    expect(list.responseBody.some((item) => item.id === contentObject.id)).toBe(true);

    const correction = await builder.post(`/${user.username}/${contentObject.slug}/corrections`, {
      text: 'Correção registrada após a publicação.',
    });
    expect(correction.response.status).toBe(201);

    const corrections = await anonymous.get(`/${user.username}/${contentObject.slug}/corrections`);
    expect(corrections.response.status).toBe(200);
    expect(corrections.responseBody).toHaveLength(1);

    const page = await fetch(`${orchestrator.webserverUrl}/${user.username}/${contentObject.slug}`);
    expect(page.status).toBe(200);
    const pageHtml = await page.text();
    expect(pageHtml).toContain('Corpo visível mesmo após a correção.');
    expect(pageHtml).toContain('Correção registrada após a publicação.');
  });

  test('corrected aparece em lista, busca, RSS e slot de capa', async () => {
    const builder = new RequestBuilder('/api/v1/contents');
    const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const { responseBody: content } = await builder.post('', {
      title: 'Corrigida indexada em buscas e listas',
      body: 'Corpo indexável da matéria corrigida.',
      type: 'news',
      status: 'published',
    });

    await builder.patch(`/${user.username}/${content.slug}`, { status: 'corrected' });

    const list = await builder.get('/?strategy=new&per_page=30');
    expect(list.response.status).toBe(200);
    expect(list.responseBody.some((item) => item.id === content.id)).toBe(true);

    const searchBuilder = new RequestBuilder('/api/v1/search');
    const search = await searchBuilder.get('?q=indexada');
    expect(search.response.status).toBe(200);
    expect(search.responseBody.some((item) => item.id === content.id)).toBe(true);

    const rss = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/rss`);
    expect(rss.status).toBe(200);
    expect(await rss.text()).toContain('Corrigida indexada em buscas e listas');

    const slots = new RequestBuilder('/api/v1/home-slots');
    await slots.buildUser({ with: ['publish:content'] });
    const put = await slots.put({ slot_key: 'highlight_1', content_id: content.id });
    expect(put.response.status).toBe(200);
    expect(put.responseBody.content.id).toBe(content.id);
  });
});

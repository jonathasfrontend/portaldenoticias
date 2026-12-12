import { defaultTabCashForAdCreation } from 'tests/constants-for-tests';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('Anúncios fora do circuito editorial', () => {
  test('anúncio não vaza em perfil, busca nem slot editorial', async () => {
    const builder = new RequestBuilder('/api/v1/contents');
    const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const editorial = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Conteúdo orgânico visível',
      body: 'Corpo orgânico.',
      status: 'published',
      type: 'news',
    });

    await orchestrator.createBalance({
      balanceType: 'user:tabcash',
      recipientId: user.id,
      amount: defaultTabCashForAdCreation,
    });

    const ad = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Anúncio que não deve vazar',
      body: 'Corpo patrocinado.',
      status: 'published',
      type: 'ad',
    });

    const profile = await builder.get(`/${user.username}?per_page=30`);
    const profileIds = profile.responseBody.map((item) => item.id);
    expect(profileIds).toContain(editorial.id);
    expect(profileIds).not.toContain(ad.id);

    const search = new RequestBuilder('/api/v1/search?q=vazar');
    const { responseBody: searchResults } = await search.get();
    expect(searchResults.some((item) => item.id === ad.id)).toBe(false);

    const slots = new RequestBuilder('/api/v1/home-slots');
    await slots.buildUser({ with: ['publish:content'] });

    const editorialSlot = await slots.put({ slot_key: 'hero', content_id: ad.id });
    expect(editorialSlot.response.status).toBe(422);

    const adSlot = await slots.put({ slot_key: 'ad_home_top', content_id: ad.id });
    expect(adSlot.response.status).toBe(200);

    const readSlots = await slots.get();
    expect(readSlots.responseBody.some((slot) => slot.content.id === ad.id)).toBe(true);
  });
});

import { randomUUID } from 'node:crypto';

import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('SEO jornalístico', () => {
  test('matéria publica JSON-LD NewsArticle com dateModified atualizado pela correção', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com JSON-LD',
      body: 'Corpo da matéria para o teste de SEO.',
      status: 'published',
    });

    await requestBuilder.post(`/${user.username}/${contentObject.slug}/corrections`, {
      text: 'Correção que atualiza o dateModified.',
    });

    const pageResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${contentObject.slug}`);
    const html = await pageResponse.text();

    expect(pageResponse.status).toBe(200);
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type":"NewsArticle"');
    expect(html).toContain('"datePublished"');
    expect(html).toContain('"dateModified"');
    expect(html).toContain('"headline":"Matéria com JSON-LD"');
  });

  test('comentário não emite JSON-LD NewsArticle', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const rootContent = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Raiz com JSON-LD',
      body: 'Corpo da raiz.',
      status: 'published',
    });

    const comment = await orchestrator.createContent({
      parent_id: rootContent.id,
      owner_id: user.id,
      body: 'Comentário que não deve emitir structured data.',
      status: 'published',
    });

    const rootResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${rootContent.slug}`);
    const rootHtml = await rootResponse.text();
    expect(rootResponse.status).toBe(200);
    expect(rootHtml).toContain('"@type":"NewsArticle"');

    const commentResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${comment.slug}`);
    const commentHtml = await commentResponse.text();
    expect(commentResponse.status).toBe(200);
    expect(commentHtml).not.toContain('application/ld+json');
  });

  test('/sitemap.xml responde 200 com lastmod e a matéria publicada', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria no sitemap',
      body: 'Corpo da matéria do sitemap.',
      status: 'published',
    });

    const response = await fetch(`${orchestrator.webserverUrl}/sitemap.xml`);
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(xml).toContain(`/${user.username}/${contentObject.slug}`);
    expect(xml).toContain('<lastmod>');
  });

  test('matéria declara canonical', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria canônica',
      body: 'Corpo da matéria canônica.',
      status: 'published',
    });

    const pageResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${contentObject.slug}`);
    const html = await pageResponse.text();

    expect(html).toContain(`rel="canonical"`);
    expect(html).toContain(`/${user.username}/${contentObject.slug}"`);
  });

  test('matéria premium serve preview no HTML estático', async () => {
    const owner = await orchestrator.createUser({
      email: `seo-premium-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });

    const contentObject = await orchestrator.createContent({
      owner_id: owner.id,
      title: 'Análise premium SEO',
      body: 'p1\n\np2\n\np3\n\np4',
      kind: 'analysis',
      status: 'published',
    });

    const html = await fetch(`${orchestrator.webserverUrl}/${owner.username}/${contentObject.slug}`).then((r) =>
      r.text(),
    );

    expect(html).toContain('p3');
    expect(html).not.toContain('p4');
    expect(html).toContain('"isAccessibleForFree":false');
    expect(html).toContain('.paywall');
  });
});

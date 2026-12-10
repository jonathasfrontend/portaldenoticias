import http from 'node:http';

import database from 'infra/database.js';
import ingestFeeds from 'jobs/ingest-feeds.js';
import ingestedItem from 'models/ingested-item.js';
import sourceFeed from 'models/source-feed.js';
import orchestrator from 'tests/orchestrator.js';

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Fonte de teste</title>
    <item>
      <title>Notícia A &amp; B</title>
      <link>https://example.com/noticia-a?utm_source=parceiro</link>
      <guid>noticia-a</guid>
      <description>Resumo da notícia A.</description>
    </item>
    <item>
      <title>Notícia A duplicada por campanha</title>
      <link>https://example.com/noticia-a?utm_medium=email</link>
      <description>Mesma URL canônica da notícia A.</description>
    </item>
    <item>
      <title>Notícia C</title>
      <link>https://example.com/noticia-c/</link>
      <description><![CDATA[Resumo da notícia C.]]></description>
    </item>
  </channel>
</rss>`;

let feedServer;
let feedServerBaseUrl;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();

  feedServer = http.createServer((request, response) => {
    if (request.url === '/feed.xml') {
      response.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
      response.end(RSS_FIXTURE);
      return;
    }

    response.writeHead(500);
    response.end('feed desabilitado não deveria ser buscado');
  });

  await new Promise((resolve) => feedServer.listen(0, '127.0.0.1', resolve));

  const { port } = feedServer.address();
  feedServerBaseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  if (feedServer) {
    await new Promise((resolve) => feedServer.close(resolve));
  }
});

describe('Fase 3 — Item 3: ingestão de fontes', () => {
  test('ingere RSS com dedupe por URL canônica e atribuição de licença', async () => {
    const feed = await sourceFeed.create({
      url: `${feedServerBaseUrl}/feed.xml`,
      license: 'CC-BY-4.0',
    });

    const summary = await ingestFeeds();

    expect(summary).toMatchObject({
      feeds: 1,
      fetched: 1,
      ingested: 2,
      duplicated: 1,
      failed: 0,
    });

    const items = await ingestedItem.findRecent();

    expect(items).toHaveLength(2);

    for (const item of items) {
      expect(item.url).toMatch(/^https:\/\/example\.com\/noticia-/);
      expect(item.feed_license).toBe('CC-BY-4.0');
      expect(item.feed_url).toBe(feed.url);
    }

    const refreshedFeed = await sourceFeed.findAll();
    expect(refreshedFeed[0].last_fetched_at).not.toBeNull();

    // Segunda execução: tudo já existe, nada novo entra.
    const secondSummary = await ingestFeeds();

    expect(secondSummary).toMatchObject({
      feeds: 1,
      fetched: 1,
      ingested: 0,
      duplicated: 3,
      failed: 0,
    });
  });

  test('feed desabilitado não é buscado', async () => {
    const disabledFeed = await sourceFeed.create({
      url: `${feedServerBaseUrl}/disabled.xml`,
      license: 'CC-BY-4.0',
    });

    await sourceFeed.setEnabled(disabledFeed.id, false);

    const summary = await ingestFeeds();

    expect(summary.feeds).toBe(1);
    expect(summary.ingested).toBe(0);
    expect(summary.duplicated).toBe(3);
    expect(summary.failed).toBe(0);
  });

  test('fonte sem license não é buscada nem inserida', async () => {
    await database.query({
      text: `INSERT INTO source_feeds (url, license) VALUES ($1, '');`,
      values: [`${feedServerBaseUrl}/sem-licenca.xml`],
    });

    const summary = await ingestFeeds();

    expect(summary.feeds).toBe(1);
    expect(summary.ingested).toBe(0);

    const unlicensedItems = await database.query(
      "SELECT count(*)::int AS total FROM ingested_items WHERE url LIKE '%sem-licenca%';",
    );

    expect(unlicensedItems.rows[0].total).toBe(0);
  });

  test('fonte sem license é rejeitada na criação (direitos obrigatórios)', async () => {
    await expect(
      sourceFeed.create({
        url: `${feedServerBaseUrl}/rejeitada.xml`,
      }),
    ).rejects.toThrow(/license/);

    const feeds = await sourceFeed.findAll();
    expect(feeds.some((feed) => feed.url.endsWith('/rejeitada.xml'))).toBe(false);
  });
});

describe('Fase 3 — Item 2/5: cache e correlação de requests', () => {
  test('resposta de rate limit não pode ser cacheada', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/_responses/rate-limit-reached`);

    expect(response.status).toBe(429);
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  test('toda resposta de API devolve X-Request-Id para correlação', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents`);
    const requestId = response.headers.get('x-request-id');

    expect(requestId).toBeTruthy();
    expect(requestId.length).toBeGreaterThan(10);
  });
});

describe('Fase 3 — Item 6: PWA', () => {
  test('manifest é instalável (192 + 512, escopo e display standalone)', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/manifest.json`);

    expect(response.status).toBe(200);

    const manifest = await response.json();

    expect(manifest).toMatchObject({
      name: 'TabNews',
      short_name: 'TabNews',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });

    const iconSizes = manifest.icons.map((icon) => icon.sizes);

    expect(iconSizes).toContain('192x192');
    expect(iconSizes).toContain('512x512');

    for (const icon of manifest.icons) {
      const iconResponse = await fetch(`${orchestrator.webserverUrl}${icon.src}`);
      const iconBuffer = Buffer.from(await iconResponse.arrayBuffer());

      expect(iconResponse.status).toBe(200);
      expect(iconResponse.headers.get('content-type')).toContain('image/png');
      expect(iconBuffer.readUInt32BE(16)).toBe(Number(icon.sizes.split('x')[0]));
      expect(iconBuffer.readUInt32BE(20)).toBe(Number(icon.sizes.split('x')[1]));
    }
  });

  test('service worker único cobre push e offline', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/sw.js`);
    const source = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('must-revalidate');
    expect(source).toContain("addEventListener('push'");
    expect(source).toContain("addEventListener('fetch'");
    expect(source).toContain("addEventListener('notificationclick'");
    expect(source).toContain("const OFFLINE_URL = '/offline'");
  });

  test('shell offline responde HTML (nunca tela branca)', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/offline`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('Você está offline');
    expect(html).toContain('rel="manifest"');
  });
});

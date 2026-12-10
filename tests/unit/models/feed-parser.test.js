import feedParser from 'models/feed-parser';

const rssFixture = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Portal Exemplo</title>
  <item>
    <title><![CDATA[Notícia com CDATA & acentos]]></title>
    <link>https://portal.exemplo.com/noticia/1?utm_source=rss</link>
    <description><![CDATA[Resumo da notícia 1.]]></description>
    <guid>portal-1</guid>
  </item>
  <item>
    <title>Segunda notícia</title>
    <link>https://portal.exemplo.com/noticia/2/</link>
    <description>Sem CDATA &amp; com entity.</description>
    <guid>portal-2</guid>
  </item>
</channel></rss>`;

const atomFixture = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Blog Exemplo</title>
  <entry>
    <title>Entrada Atom</title>
    <link rel="alternate" href="https://blog.exemplo.com/post/1"/>
    <summary>Resumo do post.</summary>
    <id>urn:uuid:aaa-bbb</id>
  </entry>
</feed>`;

describe('feed-parser model', () => {
  it('parseia RSS 2.0 com CDATA e entities', () => {
    const items = feedParser.parseFeed(rssFixture);

    expect(items).toHaveLength(2);
    expect(items[0]).toStrictEqual({
      title: 'Notícia com CDATA & acentos',
      link: 'https://portal.exemplo.com/noticia/1?utm_source=rss',
      summary: 'Resumo da notícia 1.',
      externalId: 'portal-1',
    });
    expect(items[1].summary).toBe('Sem CDATA & com entity.');
  });

  it('parseia Atom com link alternates', () => {
    const items = feedParser.parseFeed(atomFixture);

    expect(items).toHaveLength(1);
    expect(items[0]).toStrictEqual({
      title: 'Entrada Atom',
      link: 'https://blog.exemplo.com/post/1',
      summary: 'Resumo do post.',
      externalId: 'urn:uuid:aaa-bbb',
    });
  });

  it('descarta item sem link (atribuição obrigatória)', () => {
    const semLink = rssFixture.replace('<link>https://portal.exemplo.com/noticia/2/</link>', '');
    const items = feedParser.parseFeed(semLink);

    expect(items).toHaveLength(1);
  });

  it('retorna null para XML que não é feed', () => {
    expect(feedParser.parseFeed('<html><body>oi</body></html>')).toBeNull();
    expect(feedParser.parseFeed('')).toBeNull();
    expect(feedParser.parseFeed(null)).toBeNull();
  });
});

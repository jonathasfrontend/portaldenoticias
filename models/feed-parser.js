// Parser mínimo de RSS 2.0 e Atom, sem dependência externa. Ingestão de
// fontes (Fase 3, Item 3): só `title`, `link`, `summary` e o id externo do
// item — nunca o texto integral do artigo.
const XML_ENTITIES = Object.freeze({
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
});

function stripCdata(value) {
  return value
    ?.replace(/^<!\[CDATA\[/, '')
    .replace(/\]\]>$/, '')
    .trim();
}

function decodeXmlEntities(value) {
  return value
    ?.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (match) => XML_ENTITIES[match] ?? match)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .trim();
}

function clean(value) {
  return decodeXmlEntities(stripCdata(value ?? '')) || null;
}

function pickTagged(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1] : null;
}

// Atom: <link rel="alternate" href="..."> — tag com atributo href. RSS:
// <link>https://...</link> — elemento com conteúdo. O regex de tag case nos
// dois formatos, então decidir pela presença de `href`: tags sem href
// caem para o conteúdo de `<link>...</link>`.
function pickLink(block) {
  const linkTags = [...block.matchAll(/<link\b([^>]*)>/gi)];

  for (const [, attributes] of linkTags) {
    const href = attributes.match(/\bhref="?([^">\s]+)"?/i);

    if (!href) {
      continue;
    }

    const rel = attributes.match(/\brel="?([^">\s]+)"?/i);

    if (rel && rel[1].toLowerCase() !== 'alternate') {
      continue;
    }

    return clean(href[1]);
  }

  return clean(pickTagged(block, 'link'));
}

function pickItems(xml) {
  const rssItems = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((match) => match[1]);

  if (rssItems.length > 0) {
    return { format: 'rss', blocks: rssItems };
  }

  const atomEntries = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].map((match) => match[1]);

  return { format: 'atom', blocks: atomEntries };
}

// Retorna `null` para XML que não é RSS nem Atom — o job trata como feed
// inválido e registra a falha (com retry do pg-boss).
function parseFeed(xml) {
  if (typeof xml !== 'string' || !/<(rss|feed)\b/i.test(xml)) {
    return null;
  }

  const { blocks } = pickItems(xml);

  return blocks
    .map((block) => {
      const link = pickLink(block);

      if (!link) {
        return null;
      }

      return {
        title: clean(pickTagged(block, 'title')),
        link,
        summary: clean(pickTagged(block, 'description') ?? pickTagged(block, 'summary')),
        externalId: clean(pickTagged(block, 'guid') ?? pickTagged(block, 'id')),
      };
    })
    .filter(Boolean);
}

export default Object.freeze({ parseFeed });

const AUDIO_EXTENSIONS = ['mp3', 'ogg', 'oga', 'm4a', 'wav', 'aac', 'flac', 'opus'];

// Mesmo constraint do sanitizer de Markdown (`hast-util-sanitize`): só http e
// https. `javascript:` e `data:` nunca passam. Função pura para rodar também no
// browser (o componente `VideoEmbed` é renderizado no cliente).
function parseUrl(src) {
  if (typeof src !== 'string') return null;

  let parsed;

  try {
    parsed = new URL(src);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  return parsed;
}

function getYouTubeId(url) {
  const host = url.hostname.replace(/^www\./, '');

  if (host === 'youtu.be') {
    return url.pathname.slice(1).split('/')[0] || null;
  }

  if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'youtube-nocookie.com') {
    return null;
  }

  if (url.pathname === '/watch') {
    return url.searchParams.get('v');
  }

  const match = url.pathname.match(/^\/(embed|shorts|live)\/([^/?#]+)/);
  return match ? match[2] : null;
}

function getVimeoId(url) {
  const host = url.hostname.replace(/^www\./, '');

  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') {
    return null;
  }

  const match = url.pathname.match(/\/(?:video\/)?(\d+)/);
  return match ? match[1] : null;
}

// Classifica a URL em `{ kind, provider, src }` para o player. Retorna `null`
// quando a URL não é http(s) ou não aponta para um provedor suportado.
function parseEmbed(src) {
  const url = parseUrl(src);

  if (!url) return null;

  const youtubeId = getYouTubeId(url);

  if (youtubeId) {
    return {
      kind: 'iframe',
      provider: 'youtube',
      src: `https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}?rel=0`,
    };
  }

  const vimeoId = getVimeoId(url);

  if (vimeoId) {
    return {
      kind: 'iframe',
      provider: 'vimeo',
      src: `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}`,
    };
  }

  const extension = url.pathname.split('.').pop()?.toLowerCase();

  if (extension && AUDIO_EXTENSIONS.includes(extension)) {
    return {
      kind: 'audio',
      provider: 'audio',
      src: url.toString(),
    };
  }

  return null;
}

function isValidEmbedUrl(src) {
  return parseEmbed(src) !== null;
}

export default Object.freeze({
  parseEmbed,
  isValidEmbedUrl,
});

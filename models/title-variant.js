// Hash MD5 puro (sem `node:crypto`) porque o sorteio do teste A/B roda no
// browser: o mesmo `user_agent + content_id` precisa dar o mesmo bucket no
// servidor e no cliente. Implementação clássica de Joseph Myers.
const HEX_CHARS = '0123456789abcdef';
const tailoredConstants = [
  -680876936, -389564586, 606105819, -1044525330, -176418897, 1200080426, -1473231341, -45705983, 1770035416,
  -1958414417, -42063, -1990404162, 1804603682, -40341101, -1502002290, 1236535329, -165796510, -1069501632, 643717713,
  -373897302, -701558691, 38016083, -660478335, -405537848, 568446438, -1019803690, -187363961, 1163531501,
  -1444681467, -51403784, 1735328473, -1926607734, -378558, -2022574463, 1839030562, -35309556, -1530992060,
  1272893353, -155497632, -1094730640, 681279174, -358537222, -722521979, 76029189, -640364487, -421815835, 530742520,
  -995338651, -198630844, 1126891415, -1416354905, -57434055, 1700485571, -1894986606, -1051523, -2054922799, 1873313359,
  -30611744, -1560198380, 1309151649, -145523070, -1120210379, 718787259, -343485551,
];

function add32(a, b) {
  return (a + b) & 0xffffffff;
}

function cmn(q, a, b, x, s, t) {
  a = add32(add32(a, q), add32(x, t));
  return add32((a << s) | (a >>> (32 - s)), b);
}

function ff(a, b, c, d, x, s, t) {
  return cmn((b & c) | (~b & d), a, b, x, s, t);
}

function gg(a, b, c, d, x, s, t) {
  return cmn((b & d) | (c & ~d), a, b, x, s, t);
}

function hh(a, b, c, d, x, s, t) {
  return cmn(b ^ c ^ d, a, b, x, s, t);
}

function ii(a, b, c, d, x, s, t) {
  return cmn(c ^ (b | ~d), a, b, x, s, t);
}

function md5cycle(x, k) {
  let a = x[0];
  let b = x[1];
  let c = x[2];
  let d = x[3];
  let i = 0;

  for (let round = 0; round < 4; round++) {
    const [fn, shifts] = [
      [ff, [7, 12, 17, 22]],
      [gg, [5, 9, 14, 20]],
      [hh, [4, 11, 16, 23]],
      [ii, [6, 10, 15, 21]],
    ][round];

    for (let step = 0; step < 16; step++) {
      let index;
      let target;

      if (round === 0) {
        index = step;
        target = 'a';
      } else if (round === 1) {
        index = (1 + 5 * step) % 16;
        target = ['a', 'd', 'c', 'b'][step % 4];
      } else if (round === 2) {
        index = (5 + 3 * step) % 16;
        target = ['a', 'd', 'c', 'b'][step % 4];
      } else {
        index = (7 * step) % 16;
        target = ['a', 'd', 'c', 'b'][step % 4];
      }

      const s = shifts[step % 4];
      const t = tailoredConstants[i++];

      if (target === 'a') {
        a = fn(a, b, c, d, k[index], s, t);
      } else if (target === 'b') {
        b = fn(b, c, d, a, k[index], s, t);
      } else if (target === 'c') {
        c = fn(c, d, a, b, k[index], s, t);
      } else {
        d = fn(d, a, b, c, k[index], s, t);
      }
    }
  }

  x[0] = add32(a, x[0]);
  x[1] = add32(b, x[1]);
  x[2] = add32(c, x[2]);
  x[3] = add32(d, x[3]);
}

function md5block(str) {
  const blocks = [];

  for (let i = 0; i < 64; i += 4) {
    blocks[i >> 2] =
      str.charCodeAt(i) +
      (str.charCodeAt(i + 1) << 8) +
      (str.charCodeAt(i + 2) << 16) +
      (str.charCodeAt(i + 3) << 24);
  }

  return blocks;
}

function md5state(str) {
  const length = str.length;
  const state = [1732584193, -271733879, -1732584194, 271733878];
  let i;

  for (i = 64; i <= length; i += 64) {
    md5cycle(state, md5block(str.substring(i - 64, i)));
  }

  const tailString = str.substring(i - 64);
  const tail = new Array(16).fill(0);

  for (i = 0; i < tailString.length; i++) {
    tail[i >> 2] |= tailString.charCodeAt(i) << ((i % 4) << 3);
  }

  tail[i >> 2] |= 0x80 << ((i % 4) << 3);

  if (i > 55) {
    md5cycle(state, tail);
    tail.fill(0);
  }

  tail[14] = length * 8;
  md5cycle(state, tail);

  return state;
}

function rhex(number) {
  let hex = '';

  for (let j = 0; j < 4; j++) {
    hex += HEX_CHARS.charAt((number >> (j * 8 + 4)) & 0x0f) + HEX_CHARS.charAt((number >> (j * 8)) & 0x0f);
  }

  return hex;
}

function md5(input) {
  return md5state(String(input)).map(rhex).join('');
}

const MAX_PERCENT = 100;

// Flag de corte lida do ambiente do servidor (`AB_TITLE_PERCENT=0` desliga).
// O valor é passado como prop para o browser; não é `NEXT_PUBLIC_`.
function getPercent() {
  const percent = Number.parseInt(process.env.AB_TITLE_PERCENT ?? '0', 10);

  if (!Number.isFinite(percent) || percent <= 0) return 0;
  if (percent >= MAX_PERCENT) return MAX_PERCENT;

  return percent;
}

function getBucket(contentId, userAgent) {
  const hash = md5(`${userAgent ?? ''}${contentId ?? ''}`);
  return Number.parseInt(hash.slice(0, 8), 16) % MAX_PERCENT;
}

// 'B' quando o bucket do leitor cai no percentual de teste e existe título
// alternativo; 'A' (controle) em todos os outros casos.
function pickVariant({ contentId, userAgent, percent }) {
  if (!percent) return 'A';
  if (getBucket(contentId, userAgent) >= percent) return 'A';
  return 'B';
}

function getTitle({ contentId, controlTitle, variantTitle, userAgent, percent }) {
  if (!variantTitle) {
    return { title: controlTitle, variant: 'A' };
  }

  const variant = pickVariant({ contentId, userAgent, percent });

  return variant === 'B' ? { title: variantTitle, variant: 'B' } : { title: controlTitle, variant: 'A' };
}

export default Object.freeze({
  md5,
  getPercent,
  getBucket,
  pickVariant,
  getTitle,
});

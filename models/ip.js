import { isInSubnet, isIP } from 'is-in-subnet';

import webserver from 'infra/webserver';

// SEC-012: fora de serverless, `x-forwarded-for` só é confiável quando o peer
// (`request.socket.remoteAddress`) pertence a `TRUSTED_PROXIES` (CSV de CIDRs).
// Fail-closed: lista vazia/ausente ou peer fora da lista = o peer vence sempre.

const trustedProxiesCache = { raw: undefined, cidrs: [] };

function getTrustedProxies() {
  const raw = process.env.TRUSTED_PROXIES;

  // Cacheia a lista parseada pela matéria-prima (o valor bruto da env): só
  // re-parseia quando o valor muda, para respeitar envs mutáveis em testes.
  if (trustedProxiesCache.raw !== raw) {
    trustedProxiesCache.raw = raw;
    trustedProxiesCache.cidrs = (raw ?? '')
      .split(',')
      .map((cidr) => cidr.trim())
      .filter(Boolean);
  }

  return trustedProxiesCache.cidrs;
}

function normalizePeer(peer) {
  // Localhost loopback in IPv6
  if (peer === '::1') {
    return '127.0.0.1';
  }

  // IPv4-mapped IPv6 addresses
  if (peer && peer.substr(0, 7) === '::ffff:') {
    return peer.substr(7);
  }

  return peer;
}

function isTrustedPeer(peer) {
  const trustedProxies = getTrustedProxies();

  if (!peer || trustedProxies.length === 0) {
    return false;
  }

  return isInSubnet(peer, trustedProxies);
}

function extractFromRequest(request) {
  if (isRequestFromCloudflare(request)) {
    // Vercel via Cloudflare
    return request instanceof Request
      ? request.headers.get('cf-connecting-ip') // edge runtime
      : request.headers['cf-connecting-ip']; // node runtime
  }

  let realIp;

  if (request instanceof Request) {
    // edge runtime
    realIp = webserver.isServerlessRuntime
      ? request.headers.get('x-vercel-proxied-for')?.split(', ').at(-1) // Vercel
      : request.headers.get('x-forwarded-for')?.split(', ').at(-1); // remote development
  } else {
    // node runtime
    realIp = webserver.isServerlessRuntime
      ? request.headers['x-vercel-proxied-for']?.split(', ').at(-1) // Vercel
      : extractFromForwardedForUntrusted(request); // self-host (SEC-012)
  }

  if (!realIp) {
    // local development
    realIp = request.socket?.remoteAddress || '127.0.0.1';
  }

  if (!webserver.isServerlessRuntime) {
    // Localhost loopback in IPv6
    if (realIp === '::1') {
      realIp = '127.0.0.1';
    }

    // IPv4-mapped IPv6 addresses
    if (realIp.substr(0, 7) == '::ffff:') {
      realIp = realIp.substr(7);
    }
  }

  return realIp;
}

function extractFromForwardedForUntrusted(request) {
  // O peer precisa ser normalizado (`::1`, `::ffff:`) ANTES da checagem de
  // confiança, senão um proxy confiável em CIDR IPv4 nunca casa.
  const peer = normalizePeer(request.socket?.remoteAddress || '127.0.0.1');

  if (!isTrustedPeer(peer)) {
    return peer;
  }

  // Peer é um proxy confiável: o último IP da cadeia é o cliente real.
  return request.headers['x-forwarded-for']?.split(', ').at(-1) || peer;
}

function isRequestFromCloudflare(request) {
  const proxyIp =
    request instanceof Request
      ? request.headers.get('x-vercel-proxied-for')?.split(', ').at(-1) // edge runtime
      : request.headers['x-vercel-proxied-for']?.split(', ').at(-1); // node runtime

  return !!isIP(proxyIp) && isInSubnet(proxyIp, cloudflareIPs);
}

const cloudflareIPs = [
  '172.64.0.0/13',
  '162.158.0.0/15',
  '108.162.192.0/18',
  '198.41.128.0/17',
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

export default Object.freeze({
  extractFromRequest,
  isRequestFromCloudflare,
});

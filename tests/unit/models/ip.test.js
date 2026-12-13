import ip from 'models/ip.js';

// SEC-012: fora de serverless, `x-forwarded-for` só é confiável quando o peer
// (`request.socket.remoteAddress`) pertence a `TRUSTED_PROXIES`. Fail-closed:
// lista vazia/ausente = o peer vence sempre.

function createRequest({ forwardedFor, remoteAddress = '203.0.113.9' }) {
  return { headers: { 'x-forwarded-for': forwardedFor }, socket: { remoteAddress } };
}

test('sem TRUSTED_PROXIES, ignora x-forwarded-for e usa o peer', () => {
  delete process.env.TRUSTED_PROXIES;
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
});

test('com peer na lista, usa o último IP de x-forwarded-for', () => {
  process.env.TRUSTED_PROXIES = '203.0.113.0/24';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7, 198.51.100.8' }))).toBe('198.51.100.8');
  delete process.env.TRUSTED_PROXIES;
});

test('peer fora da lista continua sendo o IP confiável', () => {
  process.env.TRUSTED_PROXIES = '10.0.0.0/8';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
  delete process.env.TRUSTED_PROXIES;
});

test('peer IPv4-mapped (::ffff:) e loopback (::1) são normalizados antes da checagem', () => {
  process.env.TRUSTED_PROXIES = '203.0.113.0/24';
  expect(
    ip.extractFromRequest(createRequest({ remoteAddress: '::ffff:203.0.113.9', forwardedFor: '198.51.100.7' })),
  ).toBe('198.51.100.7');

  process.env.TRUSTED_PROXIES = '127.0.0.0/8';
  expect(ip.extractFromRequest(createRequest({ remoteAddress: '::1', forwardedFor: '198.51.100.7' }))).toBe(
    '198.51.100.7',
  );

  delete process.env.TRUSTED_PROXIES;
});

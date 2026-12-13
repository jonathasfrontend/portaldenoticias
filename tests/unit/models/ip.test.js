import ip from 'models/ip.js';

const webserverMock = vi.hoisted(() => ({
  isServerlessRuntime: false,
}));

vi.mock('infra/webserver', () => ({
  default: webserverMock,
}));

// SEC-012: fora de serverless, `x-forwarded-for` só é confiável quando o peer
// (`request.socket.remoteAddress`) pertence a `TRUSTED_PROXIES`. Fail-closed:
// lista vazia/ausente = o peer vence sempre. No runtime edge (`Request`), sem
// peer verificável, XFF nunca é confiável fora de serverless (`undefined`).

function createRequest({ forwardedFor, remoteAddress = '203.0.113.9' }) {
  return { headers: { 'x-forwarded-for': forwardedFor }, socket: { remoteAddress } };
}

beforeEach(() => {
  webserverMock.isServerlessRuntime = false;
  delete process.env.TRUSTED_PROXIES;
});

afterEach(() => {
  webserverMock.isServerlessRuntime = false;
  delete process.env.TRUSTED_PROXIES;
});

test('sem TRUSTED_PROXIES, ignora x-forwarded-for e usa o peer', () => {
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
});

test('com peer na lista, usa o último IP de x-forwarded-for', () => {
  process.env.TRUSTED_PROXIES = '203.0.113.0/24';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7, 198.51.100.8' }))).toBe('198.51.100.8');
});

test('peer fora da lista continua sendo o IP confiável', () => {
  process.env.TRUSTED_PROXIES = '10.0.0.0/8';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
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
});

test('Request (edge) em runtime não-serverless retorna undefined mesmo com XFF presente', () => {
  process.env.TRUSTED_PROXIES = '0.0.0.0/0'; // nem lista "confiável com tudo" abre exceção
  const request = new Request('http://localhost/api/v1/contents', {
    headers: { 'x-forwarded-for': '198.51.100.7' },
  });

  expect(ip.extractFromRequest(request)).toBeUndefined();
});

test('Request (edge) em serverless usa o último IP de x-vercel-proxied-for e ignora XFF', () => {
  webserverMock.isServerlessRuntime = true;
  const request = new Request('http://localhost/api/v1/contents', {
    headers: { 'x-vercel-proxied-for': '198.51.100.7, 203.0.113.5', 'x-forwarded-for': '198.51.100.99' },
  });

  expect(ip.extractFromRequest(request)).toBe('203.0.113.5');
});

test('runtime node em serverless usa o último IP de x-vercel-proxied-for', () => {
  webserverMock.isServerlessRuntime = true;
  const request = {
    headers: { 'x-vercel-proxied-for': '198.51.100.7, 203.0.113.5' },
    socket: { remoteAddress: '203.0.113.9' },
  };

  expect(ip.extractFromRequest(request)).toBe('203.0.113.5');
});

import { InternalServerError } from 'errors';
import cacheControl from 'models/cache-control.js';

// SEC-005: endpoints autenticados precisam de `private` — nunca
// `public, s-maxage`, que permite a um CDN servir resposta protegida.
describe('cache-control — privateMaxAge', () => {
  function createResponseMock() {
    const setHeaderCalls = [];

    const response = {
      getHeaders: () => ({}),
      setHeader: (name, value) => {
        setHeaderCalls.push([name, value]);
      },
    };

    return { response, setHeaderCalls };
  }

  test('define private, max-age e must-revalidate', () => {
    const { response, setHeaderCalls } = createResponseMock();

    cacheControl.privateMaxAge(60)({}, response);

    expect(setHeaderCalls).toStrictEqual([['Cache-Control', 'private, max-age=60, must-revalidate']]);
  });

  test('maxAge default é 0', () => {
    const { response, setHeaderCalls } = createResponseMock();

    cacheControl.privateMaxAge()({}, response);

    expect(setHeaderCalls[0][1]).toBe('private, max-age=0, must-revalidate');
  });

  test('não inteiro lança TypeError', () => {
    expect(() => cacheControl.privateMaxAge('60')).toThrow(TypeError);
  });

  test('propaga next quando fornecido', () => {
    const { response } = createResponseMock();
    const next = () => 'next-ok';

    expect(cacheControl.privateMaxAge(10)({}, response, next)).toBe('next-ok');
  });
});

describe('cache-control — segunda definição de Cache-Control', () => {
  test('lança InternalServerError ao redefinir o header', () => {
    const response = {
      getHeaders: () => ({}),
      setHeader: () => {},
    };

    cacheControl.noCache({}, response);

    expect(() => response.setHeader('Cache-Control', 'no-store')).toThrow(InternalServerError);
  });
});

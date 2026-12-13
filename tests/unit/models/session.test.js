import session from 'models/session.js';

function createFakeResponse() {
  const headers = {};
  return {
    getHeaders: () => headers,
    setHeader: (name, value) => {
      headers[name.toLowerCase()] = value;
    },
  };
}

test('setSessionIdCookieInResponse define SameSite=Lax', () => {
  const response = createFakeResponse();
  session.setSessionIdCookieInResponse('token-fake', response);
  expect(response.getHeaders()['set-cookie'][0]).toContain('SameSite=Lax');
});

test('clearSessionIdCookie define SameSite=Lax', () => {
  const response = createFakeResponse();
  session.clearSessionIdCookie(response);
  expect(response.getHeaders()['set-cookie'][0]).toContain('SameSite=Lax');
});

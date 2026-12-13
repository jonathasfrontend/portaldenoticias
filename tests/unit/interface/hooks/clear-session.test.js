import { clearClientSession } from 'pages/interface/hooks/useUser/clear-session.js';

test('limpa o cache SWR sem revalidar', () => {
  const mutateFn = vi.fn();
  clearClientSession({ mutateFn, swController: null });
  expect(mutateFn).toHaveBeenCalledWith(expect.any(Function), undefined, { revalidate: false });
});

test('pede ao service worker para limpar o cache', () => {
  const postMessage = vi.fn();
  clearClientSession({ mutateFn: vi.fn(), swController: { postMessage } });
  expect(postMessage).toHaveBeenCalledWith({ type: 'CLEAR_CACHE' });
});

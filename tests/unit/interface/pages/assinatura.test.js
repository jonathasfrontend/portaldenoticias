import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import AssinaturaPage from 'pages/assinatura/index.public.js';

const mocks = vi.hoisted(() => ({
  state: { user: null, isLoading: false },
  query: {},
  assign: vi.fn(),
  mutate: vi.fn(),
  fetchMock: vi.fn(),
  swrCalls: [],
  configuration: { body: { billing_provider: 'dev' } },
  entitlement: null,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ query: mocks.query ?? {}, replace: vi.fn() }),
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: mocks.state.user, isLoading: mocks.state.isLoading }),
  createErrorMessage: (body) => body?.message ?? 'erro',
}));

vi.mock('swr', () => ({
  default: (key, options) => {
    mocks.swrCalls.push({ key, options });
    mocks.lastOptions = options;

    if (key === '/api/v1/configuration') {
      return { data: mocks.configuration };
    }

    return { data: mocks.entitlement ? { body: { entitlement: mocks.entitlement } } : undefined, mutate: mocks.mutate };
  },
}));

// DefaultLayout puxa header/footer/rotas no jsdom; demais componentes reais.
vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, DefaultLayout: ({ children }) => <>{children}</> };
});

vi.stubGlobal('fetch', mocks.fetchMock);
vi.stubGlobal('location', { assign: mocks.assign });

function resposta(status, body) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

function renderPage() {
  mocks.state.user = { id: 'u1', username: 'user' };
  mocks.state.isLoading = false;

  return render(<AssinaturaPage />);
}

describe('Página /assinatura (provider stripe)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.entitlement = null;
    mocks.configuration.body.billing_provider = 'dev';
    mocks.query = {};
    mocks.swrCalls.length = 0;
  });

  test('409 mostra flash de assinatura ativa e revalida, sem redirecionar', async () => {
    mocks.fetchMock.mockResolvedValueOnce(resposta(409, { message: 'Você já possui uma assinatura ativa.' }));

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(screen.getByText(/já possui uma assinatura ativa/i)).toBeTruthy());
    expect(mocks.mutate).toHaveBeenCalled();
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  test('checkout_url absoluta redireciona sem flash de sucesso', async () => {
    mocks.configuration.body.billing_provider = 'stripe';
    mocks.fetchMock.mockResolvedValueOnce(
      resposta(201, { provider: 'stripe', checkout_url: 'https://checkout.stripe.com/c/pay/x' }),
    );

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/x'));
    expect(screen.queryByText(/ativada/i)).toBeNull();
  });

  test('checkout_url relativa (dev) mantém flash e mutate', async () => {
    mocks.fetchMock.mockResolvedValueOnce(resposta(201, { provider: 'dev', checkout_url: '/assinatura?status=ativa' }));

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(screen.getByText(/Assinatura ativada/i)).toBeTruthy());
    expect(mocks.mutate).toHaveBeenCalled();
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  test('?checkout=sucesso mostra flash informativo e liga refreshInterval até a entitlement', () => {
    mocks.query = { checkout: 'sucesso' };

    renderPage();

    expect(screen.getByText(/será ativada assim que o pagamento for confirmado/i)).toBeTruthy();

    const entitlementCall = mocks.swrCalls.find((call) => call.key === '/api/v1/billing/entitlements');

    expect(entitlementCall.options.refreshInterval).toBe(5_000);
  });

  test('?checkout=cancelado mostra flash sem erro', () => {
    mocks.query = { checkout: 'cancelado' };

    renderPage();

    expect(screen.getByText(/Checkout cancelado/i)).toBeTruthy();
  });

  test('copy do card muda quando billing_provider=stripe', () => {
    mocks.configuration.body.billing_provider = 'stripe';

    renderPage();

    expect(screen.getByText(/ambiente seguro de pagamento do Stripe/i)).toBeTruthy();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const router = { push: vi.fn(), asPath: '/' };
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next-swr', () => ({ useRevalidate: (c) => [c, vi.fn()] }));
vi.mock('react-rewards', () => ({ useReward: () => ({ reward: vi.fn(), isAnimating: false }) }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { id: 'u1' }, isLoading: false, fetchUser: vi.fn() }),
  createErrorMessage: () => 'erro',
}));

import TabCoinButtons from 'pages/interface/components/TabCoinButtons';

describe('TabCoinButtons', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('conteúdo draft renderiza botões desabilitados', () => {
    const { container } = render(<TabCoinButtons content={{ id: 'c1', status: 'draft' }} />);
    expect(container.querySelectorAll('button').length).toBe(0);
    // DisabledButtons renders chevrons without interactive buttons
    expect(container.textContent).toBe('');
  });

  it('published renderiza dois botões com aria-label atuais e clique chama fetch esperado', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        status: 201,
        json: () => Promise.resolve({ tabcoins: 2, tabcoins_credit: 2, tabcoins_debit: 0 }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('alert', vi.fn());

    render(
      <TabCoinButtons
        content={{
          id: 'c1',
          status: 'published',
          owner_username: 'alice',
          slug: 'post',
          tabcoins: 1,
          tabcoins_credit: 1,
          tabcoins_debit: 0,
        }}
      />,
    );

    const credit = screen.getByRole('button', { name: 'Creditar TabCoin' });
    const debit = screen.getByRole('button', { name: 'Debitar TabCoin' });
    expect(credit).toBeTruthy();
    expect(debit).toBeTruthy();

    fireEvent.click(credit);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/contents/alice/post/tabcoins');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({ transaction_type: 'credit' });
  });
});

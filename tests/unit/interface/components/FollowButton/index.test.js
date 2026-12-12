import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import FollowButton from 'pages/interface/components/FollowButton';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), asPath: '/' }) }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { id: 'user-1' }, isLoading: false }),
}));

describe('FollowButton', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('falha do GET /follows não vira "Seguir" e oferece retry', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', fetchMock);

    render(<FollowButton targetType="user" targetId="user-2" targetName="Ana" />);

    expect(await screen.findByText(/não foi possível verificar/i)).toBeTruthy();

    const followButton = screen.getByRole('button', { name: /Seguir Ana/ });
    expect(followButton.disabled).toBe(true);

    const retryButton = screen.getByRole('button', { name: /Tentar novamente/ });
    expect(retryButton).toBeTruthy();

    const callsBeforeRetry = fetchMock.mock.calls.length;

    fireEvent.click(retryButton);
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBeforeRetry));
  });
});

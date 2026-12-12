import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import LiveBlogFeed from 'pages/interface/components/LiveBlogFeed';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), asPath: '/' }) }));

const state = vi.hoisted(() => ({ features: [] }));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { id: 'user-1', features: state.features }, isLoading: false }),
}));

const content = { owner_username: 'redacao', slug: 'cobertura-ao-vivo' };

function mockFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'lp-1', body: 'Entrada publicada' }),
      }),
    ),
  );
}

describe('LiveBlogFeed', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    state.features = [];
  });

  it('mostra editor de entrada para quem tem review:content', async () => {
    state.features = ['review:content'];
    mockFetch();

    render(<LiveBlogFeed content={content} />);

    const textarea = await screen.findByLabelText(/nova entrada da cobertura ao vivo/i);
    expect(textarea).toBeTruthy();
    expect(screen.getByRole('button', { name: /publicar entrada/i })).toBeTruthy();
  });

  it('não mostra editor para usuário comum e informa feed vazio', async () => {
    mockFetch();

    render(<LiveBlogFeed content={content} />);

    await screen.findByText(/nenhuma atualização publicada ainda/i);
    expect(screen.queryByRole('button', { name: /publicar entrada/i })).toBeNull();
  });

  it('submeter publica entrada no endpoint live e limpa o campo', async () => {
    state.features = ['review:content'];
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'lp-1', body: 'Entrada publicada' }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<LiveBlogFeed content={content} />);

    const textarea = await screen.findByLabelText(/nova entrada da cobertura ao vivo/i);
    fireEvent.change(textarea, { target: { value: 'Primeira entrada!' } });
    fireEvent.click(screen.getByRole('button', { name: /publicar entrada/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/contents/redacao/cobertura-ao-vivo/live',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    await waitFor(() => expect(textarea.value).toBe(''));
  });
});

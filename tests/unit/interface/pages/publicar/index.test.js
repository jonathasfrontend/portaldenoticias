import { render, screen } from '@testing-library/react';

import Post from 'pages/publicar/index.public.js';

vi.mock('next/router', () => ({ useRouter: () => ({ asPath: '/publicar', push: vi.fn() }) }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { username: 'autora' }, isLoading: false }),
}));
vi.mock('@/TabNewsUI', () => ({
  Box: ({ children }) => <div>{children}</div>,
  Content: () => <div data-testid="editor" />,
  DefaultLayout: ({ children }) => <div>{children}</div>,
  Flash: ({ children }) => <div role="status">{children}</div>,
  Link: ({ children, href }) => <a href={href}>{children}</a>,
}));

describe('Publicar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renderiza o editor enquanto o SWR ainda não tem dados', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    render(<Post />);

    expect(screen.getByTestId('editor')).toBeTruthy();
    expect(screen.queryByText(/primeiro conteúdo/i)).toBeNull();
  });
});

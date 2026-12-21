import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import ThemeProvider from '@/ThemeProvider';
import UsersPage from 'pages/moderacao/usuarios/[page]/index.public.js';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  query: { page: '2' },
  state: { user: null, isLoading: false },
  swrCalls: [],
}));

vi.mock('next/router', () => ({
  default: { events: { on: vi.fn(), off: vi.fn() } },
  useRouter: () => ({
    query: mocks.query,
    replace: mocks.replace,
    push: mocks.push,
  }),
}));

vi.mock('@tabnews/ui', () => ({
  ThemeProvider: ({ children }) => <>{children}</>,
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: mocks.state.user, isLoading: mocks.state.isLoading }),
}));

vi.mock('swr', () => ({
  default: (key, options) => {
    mocks.swrCalls.push({ key, options });

    if (key === '/api/v1/users?page=2') {
      return {
        data: {
          body: [
            {
              id: 'user-2',
              username: 'jane_doe',
              description: 'Moderadora',
              features: ['read:user:list'],
              tabcoins: 12,
              tabcash: 3,
              updated_at: '2026-01-01T00:00:00.000Z',
            },
          ],
          headers: {
            get: (name) => {
              if (name === 'Link') {
                return '<http://localhost/api/v1/users?page=1>; rel="prev", <http://localhost/api/v1/users?page=3>; rel="next", <http://localhost/api/v1/users?page=3>; rel="last"';
              }
              return null;
            },
          },
        },
      };
    }

    return { data: options?.fallbackData ?? { body: [], headers: {} } };
  },
}));

vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, DefaultLayout: ({ children }) => <>{children}</> };
});

function renderPage() {
  return render(
    <ThemeProvider>
      <UsersPage />
    </ThemeProvider>,
  );
}

describe('Página /moderacao/usuarios/[page]', () => {
  beforeEach(() => {
    mocks.replace.mockReset();
    mocks.push.mockReset();
    mocks.swrCalls.length = 0;
    mocks.query.page = '2';
    mocks.state.user = {
      id: 'mod-1',
      username: 'moderador',
      features: ['read:user:list'],
    };
    mocks.state.isLoading = false;
  });

  it('renderiza linha do usuário e busca a página preservando método/URL', () => {
    renderPage();

    expect(screen.getByText('jane_doe')).toBeTruthy();
    expect(screen.getByText('Moderadora')).toBeTruthy();

    const usersCall = mocks.swrCalls.find((call) => call.key === '/api/v1/users?page=2');
    expect(usersCall).toBeTruthy();
    expect(usersCall.key).toBe('/api/v1/users?page=2');
  });

  it('redireciona para home quando usuário não tem feature de moderação', () => {
    mocks.state.user = { id: 'user-1', username: 'comum', features: [] };

    renderPage();

    expect(mocks.replace).toHaveBeenCalledWith('/');
  });
});

import { render, screen } from '@testing-library/react';

import Header from '@/Header';
import { ThemeProvider } from '@/TabNewsUI';

const { pushMock, logoutMock, state } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  logoutMock: vi.fn(),
  state: { user: null, isScreenSmall: false },
}));

vi.mock('next/router', () => {
  const router = {
    asPath: '/',
    pathname: '/',
    push: pushMock,
    events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
  };
  return {
    default: router,
    useRouter: () => router,
  };
});

vi.mock('@/Progressbar', () => ({ default: () => null }));

vi.mock('pages/interface', () => ({
  useMediaQuery: () => state.isScreenSmall,
  useUser: () => ({ user: state.user, isLoading: false, logout: logoutMock }),
}));

vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    TabCoinCount: ({ amount }) => <span>tabcoins:{amount}</span>,
    TabCashCount: ({ amount }) => <span>tabcash:{amount}</span>,
    PushSubscribe: () => <button type="button">push</button>,
    Tooltip: ({ children }) => <>{children}</>,
    useSearchBox: () => ({
      onClickSearchButton: vi.fn(),
      SearchBarButton: () => <button type="button">Pesquisar</button>,
      SearchBarMenuItem: () => <button type="button">Pesquisar menu</button>,
      SearchBoxOverlay: () => null,
      SearchIconButton: () => <button type="button">Pesquisar ícone</button>,
    }),
  };
});

vi.mock('@/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div data-testid="dropdown-trigger">{children}</div>,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onSelect }) => (
    <div role="menuitem" tabIndex={0} onClick={onSelect} onKeyDown={() => {}}>
      {children}
    </div>
  ),
  DropdownMenuLabel: ({ children }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
}));

vi.mock('@/ui/sheet', () => ({
  Sheet: ({ children }) => <div>{children}</div>,
  SheetTrigger: ({ children }) => <div data-testid="sheet-trigger">{children}</div>,
  SheetContent: ({ children }) => <div>{children}</div>,
  SheetHeader: ({ children }) => <div>{children}</div>,
  SheetTitle: ({ children }) => <div>{children}</div>,
}));

describe('Header', () => {
  beforeEach(() => {
    state.user = null;
    state.isScreenSmall = false;
    pushMock.mockReset();
    logoutMock.mockReset();
  });

  it('renderiza marca, navegação e ações para anônimo', () => {
    render(
      <ThemeProvider>
        <Header />
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: 'Página inicial Relevantes' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Relevantes' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Recentes' }).getAttribute('href')).toBe('/recentes/pagina/1');

    const login = screen.getByRole('link', { name: 'Login' });
    expect(login.getAttribute('href') === '/login' || login.getAttribute('href') === '/login?redirect=/').toBe(true);
    expect(screen.getByRole('link', { name: 'Cadastrar' }).getAttribute('href')).toBe('/cadastro');

    expect(screen.getByRole('button', { name: /Alternar tema/ })).toBeTruthy();
  });

  it('renderiza menu do usuário e reflete canListUsers', () => {
    state.user = {
      username: 'johndoe',
      features: ['read:user:list'],
      tabcoins: 10,
      tabcash: 5,
    };

    render(
      <ThemeProvider>
        <Header />
      </ThemeProvider>,
    );

    expect(screen.getByRole('button', { name: 'Abrir o menu' })).toBeTruthy();
    expect(screen.getByText('Usuários')).toBeTruthy();
  });
});

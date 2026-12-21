import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import ThemeProvider from '@/ThemeProvider';
import Seguranca from 'pages/conta/seguranca/index.public.js';

const mocks = vi.hoisted(() => ({
  state: { user: null, isLoading: false },
  replace: vi.fn(),
  fetchUser: vi.fn(),
}));

vi.mock('next/router', () => ({
  default: { events: { on: vi.fn(), off: vi.fn() } },
  useRouter: () => ({ isReady: true, query: {}, push: vi.fn(), replace: mocks.replace }),
}));

vi.mock('@tabnews/ui', () => ({
  ThemeProvider: ({ children }) => <>{children}</>,
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: mocks.state.user, isLoading: mocks.state.isLoading, fetchUser: mocks.fetchUser }),
  createErrorMessage: (body) => body?.message ?? 'erro',
}));

// FormField, Button, Flash etc. reais - só o DefaultLayout é substituído para
// não puxar header/footer no jsdom.
vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, DefaultLayout: ({ children }) => <>{children}</> };
});

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,FAKE')) },
}));

function resposta(status, body) {
  return { status, json: () => Promise.resolve(body) };
}

const RECOVERY_CODES = [
  '5H7K-2Q9T',
  'A3B4-C5D6',
  'F6G7-H8J9',
  'K2M3-N4P5',
  'Q6R7-S8T9',
  'V2W3-X4Y5',
  'Z6A7-B8C9',
  'D2E3-F4G5',
];

function usuarioAutenticado() {
  mocks.state.user = { id: 'user-1', username: 'user', features: [] };
  mocks.state.isLoading = false;
}

function renderSeguranca() {
  return render(
    <ThemeProvider>
      <Seguranca />
    </ThemeProvider>,
  );
}

describe('Página /conta/seguranca', () => {
  beforeEach(() => {
    mocks.state.user = null;
    mocks.state.isLoading = false;
    mocks.replace.mockClear();
    mocks.fetchUser.mockClear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('exibe o fluxo de ativação quando o 2FA está desativado', async () => {
    usuarioAutenticado();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(200, { enabled: false, recovery_codes_remaining: 0 })));

    renderSeguranca();

    expect(await screen.findByRole('button', { name: 'Ativar autenticação em dois fatores' })).toBeTruthy();
  });

  it('após ativar, mostra os códigos de recuperação uma única vez', async () => {
    usuarioAutenticado();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(resposta(200, { enabled: false, recovery_codes_remaining: 0 }))
      .mockResolvedValueOnce(
        resposta(200, {
          secret: 'JBSWY3DPEHPK3PXP',
          uri: 'otpauth://totp/TabNews:user?secret=JBSWY3DPEHPK3PXP',
        }),
      )
      .mockResolvedValueOnce(resposta(200, { recovery_codes: RECOVERY_CODES, enabled_at: '2026-12-14T12:00:00.000Z' }));
    vi.stubGlobal('fetch', fetchMock);

    renderSeguranca();

    // Etapa 1: senha → setup
    fireEvent.change(await screen.findByLabelText('Senha'), { target: { value: 'senha-segura' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ativar autenticação em dois fatores' }));

    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/users/me/totp/setup');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toStrictEqual({ password: 'senha-segura' });

    // Etapa 2: QR + segredo + código → enable
    expect(await screen.findByAltText('QR Code do autenticador')).toBeTruthy();
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copiar segredo' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar ativação' }));

    expect(fetchMock.mock.calls[2][0]).toBe('/api/v1/users/me/totp/enable');
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toStrictEqual({ code: '123456' });

    // Etapa 3: códigos de recuperação exibidos uma única vez
    for (const codigo of RECOVERY_CODES) {
      expect(await screen.findByText(codigo)).toBeTruthy();
    }

    expect(screen.getByRole('button', { name: 'Copiar códigos' })).toBeTruthy();
    expect(screen.getByText('Estes códigos não serão exibidos novamente.')).toBeTruthy();
  });

  it('com 2FA ativo, mostra o status e o botão para desativar', async () => {
    usuarioAutenticado();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(200, { enabled: true, recovery_codes_remaining: 6 })));

    renderSeguranca();

    expect(await screen.findByText('6 códigos de recuperação restantes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Desativar autenticação em dois fatores' })).toBeTruthy();
  });

  it('redireciona para o login quando não há usuário autenticado', async () => {
    vi.stubGlobal('fetch', vi.fn());

    renderSeguranca();

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/login?redirect=/conta/seguranca'));
  });
});

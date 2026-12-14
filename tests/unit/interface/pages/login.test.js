import { ThemeProvider } from '@primer/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import Login from 'pages/login/index.public.js';

vi.mock('next/router', () => ({
  useRouter: () => ({ isReady: true, query: {}, push: vi.fn(), replace: vi.fn() }),
}));

// O barrel do @tabnews/forms puxa fields/docs.js, que importa
// 'validation-br/dist/cnpj' sem extensão — a resolução ESM estrita do vitest
// falha. Importa aqui o useForm real e os campos usados pela página por caminho
// direto, contornando o docs.js.
vi.mock('@tabnews/forms', async () => {
  const { useForm } = await vi.importActual('@tabnews/forms/src/useForm.js');
  const { email } = await vi.importActual('@tabnews/forms/src/fields/email.js');
  const { password } = await vi.importActual('@tabnews/forms/src/fields/password.js');

  return { email, password, useForm };
});

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: null, fetchUser: vi.fn() }),
  createErrorMessage: (body) => body?.message ?? 'erro',
}));

// FormField, Box, Flash, Heading, Link, Text e ButtonWithLoader reais — só o
// DefaultLayout é substituído para não puxar header/footer no jsdom.
vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, DefaultLayout: ({ children }) => <>{children}</> };
});

function resposta(status, body) {
  return { status, json: () => Promise.resolve(body) };
}

const TOTP_CODE_REQUIRED = {
  error_location_code: 'CONTROLLER:SESSIONS:POST_HANDLER:TOTP_CODE_REQUIRED',
  message: 'Código de verificação obrigatório.',
};

function preencherCredenciais() {
  fireEvent.change(screen.getByLabelText('Seu Email'), { target: { value: 'user@example.com' } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-segura' } });
  fireEvent.click(screen.getByRole('button', { name: 'Login' }));
}

describe('Login com código de verificação (2FA)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('revela o campo de código quando o servidor exige 2FA', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(401, TOTP_CODE_REQUIRED)));

    render(
      <ThemeProvider>
        <Login />
      </ThemeProvider>,
    );
    preencherCredenciais();

    expect(await screen.findByLabelText('Código de verificação')).toBeTruthy();
  });

  it('reenvia o código junto com email e senha', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(resposta(401, TOTP_CODE_REQUIRED))
      .mockResolvedValueOnce(resposta(201, { id: 'session-1', token: 'token' }));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <Login />
      </ThemeProvider>,
    );
    preencherCredenciais();

    fireEvent.change(await screen.findByLabelText('Código de verificação'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(fetchMock.mock.calls[1][1].body).toContain('"code":"123456"');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toStrictEqual({
      email: 'user@example.com',
      password: 'senha-segura',
      code: '123456',
    });
  });

  it('erro de código inválido mantém o campo visível', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(resposta(401, TOTP_CODE_REQUIRED))
      .mockResolvedValueOnce(
        resposta(401, {
          error_location_code: 'CONTROLLER:SESSIONS:POST_HANDLER:TOTP_CODE_INVALID',
          message: 'Código de verificação inválido.',
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <Login />
      </ThemeProvider>,
    );
    preencherCredenciais();

    fireEvent.change(await screen.findByLabelText('Código de verificação'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(screen.getByText('Código de verificação inválido.')).toBeTruthy());

    expect(screen.getByLabelText('Código de verificação')).toBeTruthy();
  });
});

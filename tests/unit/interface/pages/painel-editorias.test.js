// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import EditoriasPage from 'pages/painel/editorias/index.public.js';

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), asPath: '/painel/editorias' }),
}));

const state = vi.hoisted(() => ({
  features: [],
  swrData: undefined,
  mutate: vi.fn(),
}));

vi.mock('swr', () => ({
  default: (key) => ({
    data: key ? state.swrData : undefined,
    mutate: state.mutate,
    isLoading: false,
  }),
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({
    user: { id: 'user-1', username: 'chefe', features: state.features },
    isLoading: false,
    fetchUser: vi.fn(),
  }),
  createErrorMessage: (body) => body?.message ?? 'Erro inesperado.',
}));

vi.mock('@/TabNewsUI', () => {
  function Box({ as: Component = 'div', children, ...props }) {
    return <Component {...props}>{children}</Component>;
  }

  const FormControl = ({ children }) => <div>{children}</div>;
  FormControl.Label = function FormControlLabel({ children }) {
    return <label>{children}</label>;
  };
  FormControl.Caption = function FormControlCaption({ children }) {
    return <small>{children}</small>;
  };

  return {
    Box,
    Button: (props) => <button {...props} />,
    DefaultLayout: ({ children }) => <div>{children}</div>,
    Flash: ({ children }) => <div role="status">{children}</div>,
    FormControl,
    Heading: ({ children }) => <h1>{children}</h1>,
    Link: ({ children, href }) => <a href={href}>{children}</a>,
    TextInput: (props) => <input {...props} />,
    Text: ({ children }) => <p>{children}</p>,
  };
});

describe('Painel de editorias', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    state.features = [];
    state.swrData = undefined;
    state.mutate.mockReset();
  });

  it('usuário sem manage:sections vê mensagem de permissão', () => {
    render(<EditoriasPage />);

    expect(screen.getByText(/não possui permissão/i)).toBeTruthy();
  });

  it('chefe de redação lista editorias e cria nova via POST', async () => {
    state.features = ['manage:sections'];
    state.swrData = [{ id: 's-1', slug: 'politica', name: 'Política', position: 0, parent_id: null }];

    const fetchMock = vi.fn((url, options) => {
      if (options?.method === 'POST') {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 201,
          json: () => Promise.resolve({ id: 's-new', slug: 'economia-global', name: body.name, position: 0 }),
        });
      }

      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EditoriasPage />);

    expect(await screen.findByText('Política')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/ex.: economia/i), { target: { value: 'Economia Global' } });
    fireEvent.click(screen.getByRole('button', { name: /criar editoria/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/sections',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'Economia Global', slug: undefined, position: undefined }),
        }),
      ),
    );
    expect(state.mutate).toHaveBeenCalled();
    expect(await screen.findByText(/criada\./i)).toBeTruthy();
  });

  it('renomeia editoria existente via PATCH', async () => {
    state.features = ['manage:sections'];
    state.swrData = [{ id: 's-1', slug: 'politica', name: 'Política', position: 0, parent_id: null }];

    const fetchMock = vi.fn((url, options) => {
      if (options?.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ id: 's-1', slug: 'politica', name: body.name, position: 0 }),
        });
      }

      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EditoriasPage />);

    fireEvent.click(await screen.findByRole('button', { name: /renomear/i }));
    fireEvent.change(screen.getByLabelText(/novo nome de política/i), {
      target: { value: 'Política Nacional' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/sections/s-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ name: 'Política Nacional' }),
        }),
      ),
    );
  });

  it('reordena editoria via PATCH de posição', async () => {
    state.features = ['manage:sections'];
    state.swrData = [{ id: 's-1', slug: 'politica', name: 'Política', position: 2, parent_id: null }];

    const fetchMock = vi.fn((url, options) => {
      if (options?.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ id: 's-1', slug: 'politica', name: 'Política', position: body.position }),
        });
      }

      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EditoriasPage />);

    fireEvent.change(await screen.findByLabelText(/posição de política/i), { target: { value: '5' } });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/sections/s-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ position: 5 }),
        }),
      ),
    );
  });
});

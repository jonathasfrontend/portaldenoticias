import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import CorrectionForm from 'pages/interface/components/CorrectionForm';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), asPath: '/' }) }));

const state = vi.hoisted(() => ({ user: null }));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: state.user, isLoading: false }),
  createErrorMessage: (body) => body?.message ?? 'Erro inesperado.',
}));

const content = { id: 'c-1', owner_id: 'autor-1', owner_username: 'redacao', slug: 'materia' };

describe('CorrectionForm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    state.user = null;
  });

  it('renderiza o formulário para o autor do conteúdo', () => {
    state.user = { id: 'autor-1', features: ['update:content'] };

    render(<CorrectionForm content={content} />);

    expect(screen.getByLabelText(/texto da correção/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /registrar correção/i })).toBeTruthy();
  });

  it('renderiza para editor com update:content:others', () => {
    state.user = { id: 'editor-1', features: ['update:content:others'] };

    render(<CorrectionForm content={content} />);

    expect(screen.getByRole('button', { name: /registrar correção/i })).toBeTruthy();
  });

  it('não renderiza para usuário sem relação com o conteúdo', () => {
    state.user = { id: 'visitante-1', features: [] };

    const { container } = render(<CorrectionForm content={content} />);

    expect(container.children).toHaveLength(0);
  });

  it('submete via POST e dispara onCreated com a correção criada', async () => {
    state.user = { id: 'autor-1', features: ['update:content'] };
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ id: 'corr-1', text: 'Corrigimos a data.' }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const onCreated = vi.fn();
    render(<CorrectionForm content={content} onCreated={onCreated} />);

    fireEvent.change(screen.getByLabelText(/texto da correção/i), {
      target: { value: 'Corrigimos a data.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /registrar correção/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/contents/redacao/materia/corrections',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 'corr-1', text: 'Corrigimos a data.' }));
    expect(screen.getByText(/correção registrada/i)).toBeTruthy();
  });

  it('mostra mensagem do servidor quando o POST falha', async () => {
    state.user = { id: 'autor-1', features: ['update:content'] };
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 400,
          json: () => Promise.resolve({ message: 'Correções são permitidas apenas em conteúdos raiz.' }),
        }),
      ),
    );

    render(<CorrectionForm content={content} />);

    fireEvent.change(screen.getByLabelText(/texto da correção/i), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /registrar correção/i }));

    const errorMessage = await screen.findByText(/permitidas apenas em conteúdos raiz/i);

    expect(errorMessage).toBeTruthy();
  });
});

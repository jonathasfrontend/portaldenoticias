import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const createErrorMessageMock = vi.fn((body) => body?.message || 'erro');

vi.mock('pages/interface', () => ({
  createErrorMessage: (...args) => createErrorMessageMock(...args),
}));

import NewsletterForm from 'pages/interface/components/NewsletterForm';

describe('NewsletterForm', () => {
  beforeEach(() => {
    createErrorMessageMock.mockClear();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza título, campos e botão de assinatura', () => {
    render(<NewsletterForm />);

    expect(screen.getByRole('heading', { name: 'Receba o resumo diário' })).toBeTruthy();
    expect(screen.getByLabelText('E-mail')).toBeTruthy();

    const select = screen.getByLabelText('Frequência do resumo');
    expect(select.tagName.toLowerCase()).toBe('select');
    expect(screen.getByRole('option', { name: 'Diária' }).getAttribute('value')).toBe('daily');
    expect(screen.getByRole('option', { name: 'Semanal' }).getAttribute('value')).toBe('weekly');
    expect(select.value).toBe('daily');

    expect(screen.getByRole('button', { name: 'Assinar' })).toBeTruthy();
  });

  it('envia inscrição diária e exibe mensagem de sucesso', async () => {
    globalThis.fetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });

    render(<NewsletterForm />);

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assinar' }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith('/api/v1/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ana@example.com', frequency: 'daily' }),
      });
    });

    expect(await screen.findByText(/Enviamos um e-mail de confirmação/)).toBeTruthy();
  });

  it('exibe erro quando a API falha', async () => {
    createErrorMessageMock.mockReturnValue('Mensagem de erro');
    globalThis.fetch.mockResolvedValue({ ok: false, json: () => Promise.resolve({ message: 'boom' }) });

    render(<NewsletterForm />);

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assinar' }));

    expect(await screen.findByText('Mensagem de erro')).toBeTruthy();
    expect(createErrorMessageMock).toHaveBeenCalled();
  });
});

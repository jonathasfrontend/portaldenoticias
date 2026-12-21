import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

import ConfirmNewsletter from 'pages/newsletter/confirmar/index.public.js';
import UnsubscribeNewsletter from 'pages/newsletter/descadastrar/index.public.js';

vi.mock('@/TabNewsUI', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, DefaultLayout: ({ children }) => <>{children}</> };
});

function resposta(status, body) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

describe('Newsletter confirmar', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/newsletter/confirmar?token=abc');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chama endpoint de confirmação com token e mostra sucesso', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta(200, { email: 'user@example.com' }));
    vi.stubGlobal('fetch', fetchMock);

    render(<ConfirmNewsletter />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/subscriptions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'abc' }),
    });

    expect(
      await screen.findByText('Inscrição confirmada para user@example.com. Você já recebe o resumo diário.'),
    ).toBeTruthy();
  });

  it('mostra erro quando confirmação falha', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta(400, { message: 'Token inválido.' }));
    vi.stubGlobal('fetch', fetchMock);

    render(<ConfirmNewsletter />);

    expect(await screen.findByText('Token inválido.')).toBeTruthy();
  });
});

describe('Newsletter descadastrar', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/newsletter/descadastrar?token=abc');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('chama endpoint de descadastro com token e mostra sucesso', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    render(<UnsubscribeNewsletter />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/subscriptions?token=abc', {
      method: 'DELETE',
    });

    expect(await screen.findByText('Você foi descadastrado com sucesso.')).toBeTruthy();
  });

  it('mostra erro quando descadastro falha', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta(400, { message: 'Não foi possível descadastrar.' }));
    vi.stubGlobal('fetch', fetchMock);

    render(<UnsubscribeNewsletter />);

    expect(await screen.findByText('Não foi possível descadastrar.')).toBeTruthy();
  });
});

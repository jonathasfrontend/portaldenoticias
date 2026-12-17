import { ThemeProvider } from '@primer/react';
import { act, render } from '@testing-library/react';

import Turnstile from 'pages/interface/components/Turnstile';

// Garante que o useEffect do Turnstile rode no jsdom mesmo sem `.env`
// preenchido (o valor real do `.env`, quando existe, é preservado).
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY ??= 'sitekey-de-teste';
});

// O `next/script` com estratégia `afterInteractive` injeta o `<script>` fora
// do container e de forma assíncrona no jsdom, o que tornaria a asserção de
// ausência não determinística (o script pode não existir nem com o código
// antigo). O mock abaixo renderiza o `<script>` sincronamente, provando que
// o componente NÃO o renderiza no primeiro paint e passa a renderizá-lo
// somente sob demanda (desafio na fila ou verificação).
vi.mock('next/script', async () => {
  const { createElement } = await import('react');

  function MockNextScript({ src }) {
    return createElement('script', { src });
  }

  return { default: MockNextScript };
});

const CLOUDFLARE_SCRIPT_SELECTOR = 'script[src*="challenges.cloudflare.com"]';

describe('Turnstile', () => {
  let originalWindowFetch;

  beforeEach(() => {
    originalWindowFetch = window.fetch;
  });

  afterEach(() => {
    window.fetch = originalWindowFetch;
    delete window.onloadTurnstileCallback;
  });

  it('não injeta o script da Cloudflare no primeiro render', () => {
    const { container } = render(
      <ThemeProvider>
        <Turnstile />
      </ThemeProvider>,
    );

    expect(container.querySelector(CLOUDFLARE_SCRIPT_SELECTOR)).toBeNull();
    expect(document.querySelector(CLOUDFLARE_SCRIPT_SELECTOR)).toBeNull();
  });

  it('renderiza o overlay oculto sem quebrar', () => {
    const { container } = render(
      <ThemeProvider>
        <Turnstile />
      </ThemeProvider>,
    );

    expect(container.firstChild).toBeTruthy();
  });

  it('carrega o script somente quando um desafio é detectado', async () => {
    const challengedResponse = new Response(null, {
      status: 403,
      headers: { 'cf-mitigated': 'challenge' },
    });
    const fetchMock = vi.fn().mockResolvedValue(challengedResponse);
    window.fetch = fetchMock;

    render(
      <ThemeProvider>
        <Turnstile />
      </ThemeProvider>,
    );

    expect(document.querySelector(CLOUDFLARE_SCRIPT_SELECTOR)).toBeNull();

    // O fetch desafiado entra na fila e a promessa fica pendente aguardando
    // o `onloadTurnstileCallback` (o script mockado não executa no jsdom).
    await act(async () => {
      window.fetch('/api/v1/conteudos');
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(document.querySelector(CLOUDFLARE_SCRIPT_SELECTOR)).toBeTruthy();
  });
});

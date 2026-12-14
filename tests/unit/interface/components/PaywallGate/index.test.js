import { render, screen } from '@testing-library/react';

import PaywallGate from 'pages/interface/components/PaywallGate';

const useSWRMock = vi.hoisted(() => vi.fn(() => ({ data: undefined, error: null })));

vi.mock('swr', () => ({
  default: useSWRMock,
}));

vi.mock('@/TabNewsUI', () => {
  function Box({ as: Component = 'div', children, sx, ...props }) {
    return <Component {...props}>{children}</Component>;
  }

  function Button({ as: Component = 'button', children, sx, ...props }) {
    return <Component {...props}>{children}</Component>;
  }

  function Text({ as: Component = 'p', children, sx, ...props }) {
    return <Component {...props}>{children}</Component>;
  }

  // O Viewer real (bytemd) não roda no jsdom; para o contrato do paywall basta
  // que cada parágrafo seja um nó de texto próprio, como no markdown renderizado.
  function Viewer({ value }) {
    return (
      <div>
        {String(value)
          .split(/\n{2,}/)
          .map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
      </div>
    );
  }

  return { Box, Button, Text, Viewer };
});

describe('PaywallGate', () => {
  beforeEach(() => {
    useSWRMock.mockReturnValue({ data: undefined, error: null });
  });

  test('sem acesso, mostra 3 parágrafos e o CTA .paywall', () => {
    useSWRMock.mockReturnValue({ data: undefined, error: new Error('403') });
    const { container } = render(
      <PaywallGate body={'p1\n\np2\n\np3\n\np4'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />,
    );
    expect(screen.queryByText('p4')).toBeNull();
    expect(screen.getByText('p3')).toBeTruthy();
    expect(container.querySelector('.paywall')).not.toBeNull();
  });

  test('com acesso, renderiza o texto completo', async () => {
    // Forma real do SWRFetcher global: { body: <json da rota> } e a rota /full
    // responde { body: '<texto>' }. Ler o nível errado precisa quebrar aqui.
    useSWRMock.mockReturnValue({ data: { body: { body: 'p1\n\np2\n\np3\n\np4' }, headers: {} }, error: null });
    const { container } = render(
      <PaywallGate body={'p1\n\np2\n\np3'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />,
    );
    expect(await screen.findByText('p4')).toBeTruthy();
    expect(container.querySelector('.paywall')).toBeNull();
  });

  test('durante o carregamento, mostra o preview sem CTA para não piscar paywall', () => {
    useSWRMock.mockReturnValue({ data: undefined, error: null });
    const { container } = render(
      <PaywallGate body={'p1\n\np2\n\np3\n\np4'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />,
    );
    expect(screen.getByText('p3')).toBeTruthy();
    expect(screen.queryByText('p4')).toBeNull();
    expect(container.querySelector('.paywall')).toBeNull();
  });

  test('conteúdo não premium não busca a rota completa e mostra o corpo inteiro', () => {
    useSWRMock.mockClear();
    const { container } = render(
      <PaywallGate body={'p1\n\np2\n\np3\n\np4'} isPremium={false} fullBodyUrl="/full" clobberPrefix="x-" />,
    );
    expect(useSWRMock).toHaveBeenCalledWith(null, expect.objectContaining({ revalidateOnFocus: false }));
    expect(screen.getByText('p4')).toBeTruthy();
    expect(container.querySelector('.paywall')).toBeNull();
  });

  test('matéria premium busca a rota completa com revalidação de foco desligada', () => {
    useSWRMock.mockClear();
    render(<PaywallGate body={'p1'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />);
    expect(useSWRMock).toHaveBeenCalledWith('/full', expect.objectContaining({ revalidateOnFocus: false }));
  });
});

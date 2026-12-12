import { render } from '@testing-library/react';

import Head, { DefaultHead } from 'pages/interface/components/Head';

vi.mock('next/head', () => ({
  default: ({ children }) => children,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/' }),
}));

vi.mock('pages/interface', () => ({
  useMediaQuery: () => false,
}));

vi.mock('infra/webserver.js', () => ({
  default: {
    host: 'https://www.tabnews.com.br',
    isProduction: false,
    isServerlessRuntime: false,
    isBuildTime: false,
  },
}));

describe('Head', () => {
  it('não deve declarar "article:section" quando não há editoria', () => {
    const { container } = render(<Head metadata={{ author: 'Jonathas', title: 'Conteúdo de teste' }} />);

    expect(container.querySelector('meta[property="article:section"]')).toBeNull();
  });

  it('não emite canonical "undefined" quando não há canonical', () => {
    const { container } = render(<Head metadata={{ title: 'Página' }} />);

    expect(container.querySelector('link[rel="canonical"]')).toBeNull();
    expect(container.innerHTML).not.toContain('undefined');
  });

  it('emite og:image:alt e twitter:image:alt', () => {
    const { container } = render(
      <Head metadata={{ title: 'Matéria', image: 'https://x/imagem.png', image_alt: 'Foto da fachada' }} />,
    );

    expect(container.querySelector('meta[property="og:image:alt"]').getAttribute('content')).toBe('Foto da fachada');
    expect(container.querySelector('meta[name="twitter:image:alt"]').getAttribute('content')).toBe('Foto da fachada');
  });

  it('emite article:section mesmo sem author', () => {
    const { container } = render(<Head metadata={{ title: 'Editoria', section: 'economia' }} />);

    expect(container.querySelector('meta[property="article:section"]')).not.toBeNull();
  });

  it('deve declarar "article:section" com a editoria recebida', () => {
    const { container } = render(
      <Head metadata={{ author: 'Jonathas', title: 'Conteúdo de teste', section: 'investimentos' }} />,
    );

    const section = container.querySelector('meta[property="article:section"]');

    expect(section).not.toBeNull();
    expect(section.getAttribute('content')).toBe('investimentos');
  });

  it('não deve declarar meta de Content-Security-Policy, o header HTTP é a fonte', () => {
    const { container } = render(<DefaultHead />);

    expect(container.querySelector('meta[http-equiv="Content-Security-Policy"]')).toBeNull();
  });

  it('deve injetar JSON-LD "NewsArticle" em matéria', () => {
    const { container } = render(
      <Head
        metadata={{
          type: 'article',
          title: 'Título da matéria · autor',
          headline: 'Título da matéria',
          author: 'autor',
          section: 'economia',
          url: 'https://www.tabnews.com.br/autor/titulo-da-materia',
          image: 'https://www.tabnews.com.br/imagem.png',
          published_time: '2026-12-01T10:00:00.000Z',
          modified_time: '2026-12-05T14:32:00.000Z',
        }}
      />,
    );

    const script = container.querySelector('script[type="application/ld+json"]');

    expect(script).not.toBeNull();

    const jsonLd = JSON.parse(script.textContent);

    expect(jsonLd).toStrictEqual(
      expect.objectContaining({
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: 'Título da matéria',
        datePublished: '2026-12-01T10:00:00.000Z',
        dateModified: '2026-12-05T14:32:00.000Z',
        section: 'economia',
        author: { '@type': 'Person', name: 'autor' },
      }),
    );
  });

  it('não deve injetar JSON-LD fora de matéria', () => {
    const { container } = render(
      <Head metadata={{ type: 'website', title: 'Página', published_time: '2026-12-01T10:00:00.000Z' }} />,
    );

    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
  });

  it('deve escapar "<" no JSON-LD para não fechar o script', () => {
    const { container } = render(
      <Head
        metadata={{
          type: 'article',
          title: 'Título',
          headline: 'Título com </script> no meio',
          published_time: '2026-12-01T10:00:00.000Z',
        }}
      />,
    );

    const script = container.querySelector('script[type="application/ld+json"]');

    expect(script.textContent).not.toContain('</script>');
    expect(JSON.parse(script.textContent).headline).toBe('Título com </script> no meio');
  });
});

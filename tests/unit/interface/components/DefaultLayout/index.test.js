import { render, screen } from '@testing-library/react';

import DefaultLayout from 'pages/interface/components/DefaultLayout';

vi.mock('pages/interface', () => ({
  Head: () => null,
}));

vi.mock('@/GoToTopButton', () => ({
  default: () => null,
}));

vi.mock('@/TabNewsUI', () => {
  function Box({ as: Component = 'div', children, sx, className, ...props }) {
    return (
      <Component className={className} {...props}>
        {children}
      </Component>
    );
  }

  return {
    Box,
    BreakingBar: () => <div data-testid="breaking-bar">breaking</div>,
    Footer: () => <footer data-testid="footer">footer</footer>,
    Header: () => <header data-testid="header">header</header>,
    NewsletterForm: () => <section aria-label="Assinar newsletter">newsletter</section>,
    SectionNav: () => <nav data-testid="section-nav">nav</nav>,
  };
});

describe('DefaultLayout', () => {
  it('oferece skip link e alvo no main', () => {
    render(
      <DefaultLayout>
        <p>conteÃƒÂºdo</p>
      </DefaultLayout>,
    );

    const skipLink = screen.getByRole('link', { name: /pular para o conte/i });

    expect(skipLink.getAttribute('href')).toBe('#conteudo');
    expect(document.querySelector('main#conteudo')).not.toBeNull();
  });

  it('monta o formulÃƒÂ¡rio da newsletter antes do rodapÃƒÂ©', () => {
    render(
      <DefaultLayout>
        <p>conteÃƒÂºdo</p>
      </DefaultLayout>,
    );

    expect(screen.getByRole('region', { name: /assinar newsletter/i })).toBeTruthy();
  });

  it('aplica largura small e mantÃƒÂ©m ordem header -> main -> newsletter -> footer', () => {
    const { container } = render(
      <DefaultLayout containerWidth="small">
        <p>conteÃƒÂºdo</p>
      </DefaultLayout>,
    );

    const main = container.querySelector('main#conteudo');
    expect(main).not.toBeNull();
    expect(main.className).toContain('max-w-xl');

    const header = screen.getByTestId('header');
    const newsletter = screen.getByRole('region', { name: /assinar newsletter/i });
    const footer = screen.getByTestId('footer');

    expect(header.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(main.compareDocumentPosition(newsletter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(newsletter.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getByTestId('breaking-bar')).toBeTruthy();
    expect(screen.getByTestId('section-nav')).toBeTruthy();
  });
});

import { render, screen } from '@testing-library/react';

import DefaultLayout from 'pages/interface/components/DefaultLayout';

vi.mock('@tabnews/ui', () => ({
  GoToTopButton: () => null,
}));

vi.mock('pages/interface', () => ({
  Head: () => null,
}));

vi.mock('@/TabNewsUI', () => {
  function Box({ as: Component = 'div', children, sx, ...props }) {
    return <Component {...props}>{children}</Component>;
  }

  return {
    Box,
    BreakingBar: () => null,
    Footer: () => null,
    Header: () => null,
    NewsletterForm: () => <section aria-label="Assinar newsletter">newsletter</section>,
    SectionNav: () => null,
  };
});

describe('DefaultLayout', () => {
  it('oferece skip link e alvo no main', () => {
    render(
      <DefaultLayout>
        <p>conteúdo</p>
      </DefaultLayout>,
    );

    const skipLink = screen.getByRole('link', { name: /pular para o conteúdo/i });

    expect(skipLink.getAttribute('href')).toBe('#conteudo');
    expect(document.querySelector('main#conteudo')).not.toBeNull();
  });

  it('monta o formulário da newsletter antes do rodapé', () => {
    render(
      <DefaultLayout>
        <p>conteúdo</p>
      </DefaultLayout>,
    );

    expect(screen.getByRole('region', { name: /assinar newsletter/i })).toBeTruthy();
  });
});

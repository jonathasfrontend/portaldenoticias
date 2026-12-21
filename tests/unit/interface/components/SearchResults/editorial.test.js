import { render, screen } from '@testing-library/react';

import SearchResults from 'pages/interface/components/SearchResults';

vi.mock('@/TabNewsUI', () => ({
  EmptyState: ({ title }) => <div>{title}</div>,
  Link: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  PastTime: () => <span>agora</span>,
}));

vi.mock('@/TabNewsUI/icons', () => ({
  ChevronLeftIcon: () => null,
  ChevronRightIcon: () => null,
}));

describe('SearchResults (editorial)', () => {
  it('mostra estado vazio quando nao ha resultados', () => {
    render(
      <SearchResults
        query="termo"
        section=""
        contents={[]}
        pagination={{ previousPage: null, nextPage: null, totalRows: 0 }}
        isLoading={false}
      />,
    );

    expect(screen.getByText('Nenhum resultado encontrado')).toBeTruthy();
  });

  it('renderiza lista editorial com links', () => {
    render(
      <SearchResults
        query="juros"
        section=""
        contents={[
          {
            id: '1',
            owner_username: 'ana',
            slug: 'titulo',
            title: 'Titulo juros',
            body: 'Resumo do conteudo',
            published_at: '2026-01-01T00:00:00Z',
          },
        ]}
        pagination={{ previousPage: null, nextPage: null, totalRows: 1 }}
        isLoading={false}
      />,
    );

    expect(screen.getByRole('link', { name: /Titulo juros/i }).getAttribute('href')).toBe('/ana/titulo');
    expect(screen.getByText(/ana/)).toBeTruthy();
  });
});

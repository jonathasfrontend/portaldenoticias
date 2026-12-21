import { render, screen } from '@testing-library/react';

import SearchResults from 'pages/interface/components/SearchResults';

vi.mock('@/TabNewsUI', () => {
  function Link({ href, children, ...props }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  }
  function EmptyState({ title }) {
    return <div>{title}</div>;
  }
  function PastTime() {
    return null;
  }

  return { EmptyState, Link, PastTime };
});

vi.mock('@/TabNewsUI/icons', () => ({
  ChevronLeftIcon: () => null,
  ChevronRightIcon: () => null,
}));

describe('SearchResults', () => {
  it('preserva a editoria no link de próxima página', () => {
    render(
      <SearchResults
        query="juros"
        section="economia"
        contents={[]}
        pagination={{ previousPage: null, nextPage: 2, totalRows: 10 }}
        isLoading={false}
      />,
    );

    const nextLink = screen.getByRole('link', { name: /próximo/i });

    expect(nextLink.getAttribute('href')).toBe('/busca?q=juros&section=economia&page=2');
  });
});

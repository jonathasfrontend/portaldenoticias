import { render, screen } from '@testing-library/react';

import SearchResults from 'pages/interface/components/SearchResults';

vi.mock('@/TabNewsUI', () => {
  function Link({ href, children }) {
    return <a href={href}>{children}</a>;
  }
  function Text({ children }) {
    return <span>{children}</span>;
  }
  function Box({ children }) {
    return <div>{children}</div>;
  }
  function Heading({ children }) {
    return <h2>{children}</h2>;
  }
  function Label({ children }) {
    return <span>{children}</span>;
  }
  function PastTime() {
    return null;
  }

  return { Box, Heading, Label, Link, PastTime, Text };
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

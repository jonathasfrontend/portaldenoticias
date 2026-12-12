import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, DefaultLayout, FormControl, Heading, SearchResults, TextInput } from '@/TabNewsUI';
import { SearchIcon } from '@/TabNewsUI/icons';
import buildSearchUrl from 'pages/interface/utils/search-url';

export default function SearchPage() {
  const router = useRouter();
  const { q, section, page } = router.query;

  const query = typeof q === 'string' ? q : '';
  const sectionSlug = typeof section === 'string' ? section : '';
  const currentPage = Number(page) || 1;

  const [term, setTerm] = useState(query);

  useEffect(() => {
    setTerm(query);
  }, [query]);

  const searchParams = new URLSearchParams({ q: query, page: String(currentPage) });
  if (sectionSlug) searchParams.set('section', sectionSlug);

  const {
    data: { body: results, headers },
    isLoading,
  } = useSWR(query ? `/api/v1/search?${searchParams.toString()}` : null, {
    fallbackData: { body: [], headers: {} },
    revalidateOnFocus: false,
  });

  const pagination = parsePagination(headers, currentPage);

  function handleSubmit(event) {
    event.preventDefault();

    const trimmedTerm = term.trim();

    if (!trimmedTerm) {
      router.push('/busca');
      return;
    }

    router.push(buildSearchUrl(trimmedTerm, { section: sectionSlug }));
  }

  return (
    <DefaultLayout metadata={{ title: query ? `Busca por "${query}"` : 'Buscar' }}>
      <Heading as="h1" sx={{ width: '100%', mb: 3 }}>
        Buscar
      </Heading>

      <Box as="form" onSubmit={handleSubmit} sx={{ display: 'flex', width: '100%', gap: 3, alignItems: 'end', mb: 4 }}>
        <FormControl sx={{ flex: 1 }}>
          <FormControl.Label>Termo de busca</FormControl.Label>
          <TextInput
            type="search"
            name="q"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Título, autor ou editoria"
            sx={{ width: '100%' }}
          />
        </FormControl>
        <Button type="submit" variant="primary" leadingVisual={SearchIcon}>
          Buscar
        </Button>
      </Box>

      <SearchResults
        query={query}
        section={sectionSlug}
        contents={results}
        pagination={pagination}
        isLoading={Boolean(query) && isLoading}
      />
    </DefaultLayout>
  );
}

function parsePagination(headers, currentPage) {
  const linkHeader = headers?.get?.('Link');
  const totalRows = Number(headers?.get?.('X-Pagination-Total-Rows')) || 0;

  const pagination = {
    currentPage,
    totalRows,
    previousPage: null,
    nextPage: null,
  };

  if (!linkHeader) {
    return pagination;
  }

  for (const part of linkHeader.split(',')) {
    const match = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);

    if (!match) continue;

    const [, url, rel] = match;
    const pageNumber = Number(new URL(url, 'http://localhost').searchParams.get('page'));

    if (rel === 'prev') pagination.previousPage = pageNumber;
    if (rel === 'next') pagination.nextPage = pageNumber;
  }

  return pagination;
}

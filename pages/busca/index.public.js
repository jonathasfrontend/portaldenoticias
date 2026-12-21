import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { DefaultLayout, SearchResults } from '@/TabNewsUI';
import { SearchIcon } from '@/TabNewsUI/icons';
import { Button } from '@/ui/button';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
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
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Buscar</h1>

        <form onSubmit={handleSubmit} className="mb-6 flex w-full flex-col gap-3 sm:flex-row sm:items-end">
          <div className="grid flex-1 gap-2">
            <Label htmlFor="search-term">Termo de busca</Label>
            <Input
              id="search-term"
              type="search"
              name="q"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Título, autor ou editoria"
              className="w-full"
            />
          </div>
          <Button type="submit" variant="default" className="gap-2">
            <SearchIcon size={16} aria-hidden="true" />
            Buscar
          </Button>
        </form>

        <SearchResults
          query={query}
          section={sectionSlug}
          contents={results}
          pagination={pagination}
          isLoading={Boolean(query) && isLoading}
        />
      </div>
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

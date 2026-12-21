import { truncate } from '@tabnews/helpers';

import { EmptyState, Link, PastTime } from '@/TabNewsUI';
import { ChevronLeftIcon, ChevronRightIcon } from '@/TabNewsUI/icons';
import buildSearchUrl from 'pages/interface/utils/search-url';

export default function SearchResults({ query, section, contents, pagination, isLoading }) {
  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Buscando...</p>;
  }

  if (!query) {
    return <p className="text-sm text-muted-foreground">Digite um termo para buscar notícias e conteúdos.</p>;
  }

  return (
    <div aria-live="polite" className="w-full">
      <p className="mb-4 text-sm text-muted-foreground">
        {pagination.totalRows} resultado{pagination.totalRows === 1 ? '' : 's'} para &quot;{query}&quot;
      </p>

      {contents.length === 0 ? (
        <EmptyState title="Nenhum resultado encontrado" />
      ) : (
        <ol className="m-0 grid list-none gap-4 p-0">
          {contents.map((content) => (
            <li key={content.id} className="border-b border-border pb-4 last:border-b-0">
              <h2 className="mb-1 font-display text-xl font-semibold tracking-tight">
                <Link
                  href={`/${content.owner_username}/${content.slug}`}
                  className="text-foreground no-underline hover:text-primary-strong hover:underline">
                  {highlight(content.title, query)}
                </Link>
              </h2>

              <p className="mb-2 text-sm text-muted-foreground">
                {highlight(truncate(stripMarkdown(content.summary ?? content.body ?? ''), 180), query)}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full border border-border bg-muted px-2 py-0.5 font-medium text-foreground">
                  {content.owner_username}
                </span>
                <PastTime date={content.published_at} />
              </div>
            </li>
          ))}
        </ol>
      )}

      <nav className="mt-6 flex items-center justify-center gap-4 text-sm" aria-label="Paginação">
        {pagination.previousPage ? (
          <Link
            href={buildSearchUrl(query, { section, page: pagination.previousPage })}
            className="inline-flex items-center gap-1">
            <ChevronLeftIcon size={16} /> Anterior
          </Link>
        ) : (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <ChevronLeftIcon size={16} /> Anterior
          </span>
        )}

        {pagination.nextPage ? (
          <Link
            href={buildSearchUrl(query, { section, page: pagination.nextPage })}
            className="inline-flex items-center gap-1">
            Próximo <ChevronRightIcon size={16} />
          </Link>
        ) : (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            Próximo <ChevronRightIcon size={16} />
          </span>
        )}
      </nav>
    </div>
  );
}

function stripMarkdown(text) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function highlight(text, query) {
  if (!query || !text) return text;

  const normalizedText = String(text);
  const normalizedQuery = query.trim();

  if (!normalizedQuery) return normalizedText;

  const escapedQuery = normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = normalizedText.split(new RegExp(`(${escapedQuery})`, 'gi'));

  return parts.map((part, index) =>
    part.toLowerCase() === normalizedQuery.toLowerCase() ? <mark key={index}>{part}</mark> : part,
  );
}

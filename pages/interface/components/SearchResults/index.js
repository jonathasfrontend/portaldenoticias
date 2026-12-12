import { truncate } from '@tabnews/helpers';

import { Box, Heading, Label, Link, PastTime, Text } from '@/TabNewsUI';
import { ChevronLeftIcon, ChevronRightIcon } from '@/TabNewsUI/icons';
import buildSearchUrl from 'pages/interface/utils/search-url';

export default function SearchResults({ query, section, contents, pagination, isLoading }) {
  if (isLoading) {
    return (
      <Text as="p" sx={{ color: 'fg.muted' }}>
        Buscando…
      </Text>
    );
  }

  if (!query) {
    return (
      <Text as="p" sx={{ color: 'fg.muted' }}>
        Digite um termo para buscar notícias e conteúdos.
      </Text>
    );
  }

  return (
    <Box aria-live="polite" sx={{ width: '100%' }}>
      <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
        {pagination.totalRows} resultado{pagination.totalRows === 1 ? '' : 's'} para “{query}”
      </Text>

      {contents.length === 0 ? (
        <Text as="p">Nenhum resultado encontrado.</Text>
      ) : (
        <Box as="ol" sx={{ display: 'grid', gap: 4, listStyle: 'none', m: 0, p: 0 }}>
          {contents.map((content) => (
            <Box
              as="li"
              key={content.id}
              sx={{
                pb: 3,
                borderBottomWidth: 1,
                borderBottomStyle: 'solid',
                borderColor: 'border.muted',
              }}>
              <Heading as="h2" sx={{ fontSize: 2, mb: 1 }}>
                <Link href={`/${content.owner_username}/${content.slug}`}>{highlight(content.title, query)}</Link>
              </Heading>

              <Text as="p" sx={{ mb: 2, color: 'fg.muted' }}>
                {highlight(truncate(stripMarkdown(content.summary ?? content.body ?? ''), 180), query)}
              </Text>

              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 2,
                  alignItems: 'center',
                  fontSize: 0,
                  color: 'fg.muted',
                }}>
                <Label>{content.owner_username}</Label>
                <PastTime date={content.published_at} />
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'center', gap: 4, mt: 4 }}>
        {pagination.previousPage ? (
          <Link href={buildSearchUrl(query, { section, page: pagination.previousPage })}>
            <ChevronLeftIcon size={16} /> Anterior
          </Link>
        ) : (
          <Text color="fg.muted">
            <ChevronLeftIcon size={16} /> Anterior
          </Text>
        )}

        {pagination.nextPage ? (
          <Link href={buildSearchUrl(query, { section, page: pagination.nextPage })}>
            Próximo <ChevronRightIcon size={16} />
          </Link>
        ) : (
          <Text color="fg.muted">
            Próximo <ChevronRightIcon size={16} />
          </Text>
        )}
      </Box>
    </Box>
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

// Destaca o termo sem `dangerouslySetInnerHTML`: o texto continua sendo
// interpretado como texto pelo React.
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

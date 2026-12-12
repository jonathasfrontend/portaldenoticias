import { Box, Link, Text } from '@/TabNewsUI';
import { ChevronLeftIcon, ChevronRightIcon } from '@/TabNewsUI/icons';

export default function Pagination({ previousPage, nextPage, basePath }) {
  const previousPageUrl = `${basePath}/${previousPage}`;
  const nextPageUrl = `${basePath}/${nextPage}`;

  return (
    <Box
      as="nav"
      aria-label="Paginação"
      sx={{
        display: 'flex',
        width: '100%',
        justifyContent: 'center',
        whiteSpace: 'nowrap',
        gap: 4,
        m: 4,
        mb: 2,
      }}>
      {previousPage ? (
        <Link href={previousPageUrl} scroll={false}>
          <ChevronLeftIcon size={16} />
          Anterior
        </Link>
      ) : (
        <Text color="fg.muted" role="link" aria-disabled="true">
          <ChevronLeftIcon size={16} />
          Anterior
        </Text>
      )}

      {nextPage ? (
        <Link href={nextPageUrl}>
          Próximo
          <ChevronRightIcon size={16} />
        </Link>
      ) : (
        <Text color="fg.muted" role="link" aria-disabled="true">
          Próximo
          <ChevronRightIcon size={16} />
        </Text>
      )}
    </Box>
  );
}

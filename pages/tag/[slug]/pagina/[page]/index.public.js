import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout } from '@/TabNewsUI';
import editorialPage from 'models/editorial-page.js';

export default function TagPaginatedPage({ entityFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · ${entityFound.name} · Tags`,
        description: `Conteúdos publicados com a tag ${entityFound.name}.`,
      }}>
      <ContentList
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath={`/tag/${entityFound.slug}/pagina`}
        emptyStateProps={{ title: 'Nenhum conteúdo com esta tag' }}
      />
    </DefaultLayout>
  );
}

export function getStaticPaths() {
  return {
    paths: [],
    fallback: 'blocking',
  };
}

export const getStaticProps = getStaticPropsRevalidate(async (context) => {
  const pageFound = await editorialPage.findEditorialPage({
    entityType: 'tag',
    slug: context.params.slug,
    page: context.params.page,
  });

  if (!pageFound) {
    return {
      notFound: true,
      revalidate: 60,
    };
  }

  return {
    props: pageFound,
    revalidate: 60,
  };
});

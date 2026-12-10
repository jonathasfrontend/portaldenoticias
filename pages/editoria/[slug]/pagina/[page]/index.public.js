import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout } from '@/TabNewsUI';
import editorialPage from 'models/editorial-page.js';

export default function SectionPaginatedPage({ entityFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · ${entityFound.name} · Editorias`,
        description: `Conteúdos publicados na editoria ${entityFound.name}.`,
      }}>
      <ContentList
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath={`/editoria/${entityFound.slug}/pagina`}
        emptyStateProps={{ title: 'Nenhum conteúdo nesta editoria' }}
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
    entityType: 'section',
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

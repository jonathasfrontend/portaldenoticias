import { getStaticPropsRevalidate } from 'next-swr';

import { Box, ContentList, DefaultLayout, FollowButton } from '@/TabNewsUI';
import editorialPage from 'models/editorial-page.js';

export default function SectionPage({ entityFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `${entityFound.name} · Editorias`,
        description: `Conteúdos publicados na editoria ${entityFound.name}.`,
      }}>
      <Box sx={{ display: 'flex', width: '100%', alignItems: 'center', gap: 2, mb: 3 }}>
        <FollowButton targetType="section" targetId={entityFound.id} targetName={entityFound.name} />
      </Box>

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
    page: 1,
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

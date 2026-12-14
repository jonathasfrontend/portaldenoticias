import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout, RecentTabNav } from '@/TabNewsUI';
import { getRecentStaticProps } from 'queries/recentQueries';

export default function Home({ adFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · Recentes`,
        description: 'Publicações no TabNews ordenadas pelas mais recentes.',
      }}>
      <RecentTabNav />
      <ContentList
        ad={adFound}
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath="/recentes/pagina"
      />
    </DefaultLayout>
  );
}

export function getStaticPaths() {
  return {
    paths: [{ params: { page: '1' } }, { params: { page: '2' } }, { params: { page: '3' } }],
    fallback: 'blocking',
  };
}

export const getStaticProps = getStaticPropsRevalidate(
  getRecentStaticProps({
    strategy: 'new',
    where: {
      parent_id: null,
      status: ['published', 'corrected'],
      type: ['content', 'news'],
    },
    attributes: {
      exclude: ['body'],
    },
    basePath: '/recentes/pagina',
    revalidate: 60,
  }),
);

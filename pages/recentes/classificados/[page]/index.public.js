import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout, RecentTabNav } from '@/TabNewsUI';
import { getRecentStaticProps } from 'queries/recentQueries';

export default function ContentsPage({ contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · Classificados Recentes`,
        description: 'Classificados do TabNews ordenados pelos mais recentes.',
        noIndex: true,
      }}>
      <RecentTabNav />
      <ContentList
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath="/recentes/classificados"
      />
    </DefaultLayout>
  );
}

export const getStaticProps = getStaticPropsRevalidate(
  getRecentStaticProps({
    strategy: 'new',
    where: {
      status: 'published',
      type: 'ad',
    },
    attributes: {
      exclude: ['body'],
    },
    basePath: '/recentes/classificados',
    revalidate: 10,
    adCount: 0,
  }),
);

export function getStaticPaths() {
  return {
    paths: [{ params: { page: '1' } }, { params: { page: '2' } }, { params: { page: '3' } }],
    fallback: 'blocking',
  };
}

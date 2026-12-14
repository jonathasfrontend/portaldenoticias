import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout } from '@/TabNewsUI';
import { getRecentStaticProps } from 'queries/recentQueries';

export default function Home({ adsFound, contentListFound, pagination }) {
  return (
    <DefaultLayout metadata={{ title: `Página ${pagination.currentPage} · Relevantes` }}>
      <ContentList ads={adsFound} contentList={contentListFound} pagination={pagination} paginationBasePath="/pagina" />
    </DefaultLayout>
  );
}

export function getStaticPaths() {
  return {
    paths: [{ params: { page: '2' } }, { params: { page: '3' } }],
    fallback: 'blocking',
  };
}

export const getStaticProps = getStaticPropsRevalidate(
  getRecentStaticProps({
    strategy: 'relevant',
    where: {
      parent_id: null,
      status: ['published', 'corrected'],
    },
    basePath: '/pagina',
    revalidate: 60,
    adCount: 3,
    adProp: 'adsFound',
  }),
);

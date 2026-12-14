import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout, RecentTabNav } from '@/TabNewsUI';
import removeMarkdown from 'models/remove-markdown';
import { getRecentStaticProps } from 'queries/recentQueries';

export default function CommentsPage({ adFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · Comentários Recentes`,
        description: 'Comentários no TabNews ordenados pelos mais recentes.',
      }}>
      <RecentTabNav />
      <ContentList
        ad={adFound}
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath="/recentes/comentarios"
      />
    </DefaultLayout>
  );
}

export const getStaticProps = getStaticPropsRevalidate(
  getRecentStaticProps({
    strategy: 'new',
    where: {
      status: 'published',
      $not_null: ['parent_id'],
    },
    basePath: '/recentes/comentarios',
    revalidate: 1,
    transformContentList: (secureContentListFound) => {
      for (const content of secureContentListFound) {
        content.body = removeMarkdown(content.body, { maxLength: 255 });
      }
    },
  }),
);

export function getStaticPaths() {
  return {
    paths: [{ params: { page: '1' } }, { params: { page: '2' } }, { params: { page: '3' } }],
    fallback: 'blocking',
  };
}

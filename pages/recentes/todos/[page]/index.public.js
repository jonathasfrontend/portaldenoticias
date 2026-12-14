import { getStaticPropsRevalidate } from 'next-swr';

import { ContentList, DefaultLayout, RecentTabNav } from '@/TabNewsUI';
import removeMarkdown from 'models/remove-markdown';
import { getRecentStaticProps } from 'queries/recentQueries';

export default function ContentsPage({ adFound, contentListFound, pagination }) {
  return (
    <DefaultLayout
      metadata={{
        title: `Página ${pagination.currentPage} · Conteúdos Recentes`,
        description: 'Conteúdos no TabNews ordenados pelos mais recentes.',
      }}>
      <RecentTabNav />
      <ContentList
        ad={adFound}
        contentList={contentListFound}
        pagination={pagination}
        paginationBasePath="/recentes/todos"
      />
    </DefaultLayout>
  );
}

export const getStaticProps = getStaticPropsRevalidate(
  getRecentStaticProps({
    strategy: 'new',
    where: {
      status: ['published', 'corrected'],
    },
    basePath: '/recentes/todos',
    revalidate: 1,
    transformContentList: (secureContentListFound) => {
      for (const content of secureContentListFound) {
        if (content.parent_id) {
          content.body = removeMarkdown(content.body, { maxLength: 255 });
        } else {
          delete content.body;
        }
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

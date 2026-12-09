import { useState } from 'react';
import useSWR from 'swr';

import { Box, Button, ContentList, DefaultLayout, Flash, Heading, Link, Text } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

const PER_PAGE = 20;

export default function FeedPage() {
  const { user, isLoading: isUserLoading } = useUser();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useSWR(user ? `/api/v1/feed?page=${page}&per_page=${PER_PAGE}` : null, {
    revalidateOnFocus: true,
    keepPreviousData: true,
  });

  const contentList = data?.body ?? [];
  const hasNextPage = contentList.length === PER_PAGE;

  return (
    <DefaultLayout metadata={{ title: 'Meu feed' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1" sx={{ mb: 3 }}>
          Meu feed
        </Heading>

        {!isUserLoading && !user && (
          <Flash variant="warning">
            Faça <Link href="/login?redirect=/feed">login</Link> para ver as publicações das editorias e autores que
            você segue.
          </Flash>
        )}

        {user && (
          <>
            {isLoading ? (
              <Text>Carregando seu feed...</Text>
            ) : (
              <ContentList
                contentList={contentList}
                emptyStateProps={{
                  title: 'Seu feed está vazio',
                  description:
                    'Siga editorias e autores para acompanhar as publicações mais recentes aqui. Explore as editorias no menu superior.',
                }}
              />
            )}

            {contentList.length > 0 && (
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'space-between', mt: 3 }}>
                <Button disabled={page === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                  Anterior
                </Button>
                <Button disabled={!hasNextPage} onClick={() => setPage((current) => current + 1)}>
                  Próxima
                </Button>
              </Box>
            )}
          </>
        )}
      </Box>
    </DefaultLayout>
  );
}

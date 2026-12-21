import { useState } from 'react';
import useSWR from 'swr';

import { ContentList, DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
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
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Meu feed</h1>

        {!isUserLoading && !user && (
          <Alert>
            <AlertDescription>
              Faça{' '}
              <Link
                href="/login?redirect=/feed"
                className="font-medium text-primary-strong underline underline-offset-4">
                login
              </Link>{' '}
              para ver as publicações das editorias e autores que você segue.
            </AlertDescription>
          </Alert>
        )}

        {user && (
          <>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando seu feed...</p>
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
              <div className="mt-6 flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}>
                  Anterior
                </Button>
                <Button variant="outline" disabled={!hasNextPage} onClick={() => setPage((current) => current + 1)}>
                  Próxima
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </DefaultLayout>
  );
}

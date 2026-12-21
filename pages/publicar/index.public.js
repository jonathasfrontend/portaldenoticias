import { useRouter } from 'next/router';
import { useEffect } from 'react';
import useSWR from 'swr';

import { Content, DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { useUser } from 'pages/interface';

export default function Post() {
  const router = useRouter();
  const { user, isLoading } = useUser();
  const { data: contentsData } = useSWR(user ? `/api/v1/contents/${user.username}?strategy=new&per_page=1` : null, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
  const contents = contentsData?.body;

  useEffect(() => {
    if (router && !user && !isLoading) {
      router.push(`/login?redirect=${router.asPath}`);
    }
  }, [user, router, isLoading]);

  return (
    <DefaultLayout metadata={{ title: 'Publicar novo conteúdo' }}>
      {contents?.length === 0 && (
        <div className="mb-3 w-full">
          <Alert>
            <AlertDescription>
              Você está prestes a publicar seu primeiro conteúdo.{' '}
              <Link href={`/${user.username}`}>Confira como está seu perfil.</Link>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <Content mode="edit" />
    </DefaultLayout>
  );
}

import { useRouter } from 'next/router';
import { useEffect } from 'react';

import { DefaultLayout, EditorialPanel } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

export default function PainelPage() {
  const router = useRouter();
  const { user, isLoading } = useUser();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login?redirect=/painel');
    }
  }, [user, isLoading, router]);

  const hasEditorialFeature = user?.features?.some((feature) =>
    ['create:content:news', 'review:content', 'publish:content'].includes(feature),
  );

  useEffect(() => {
    if (!isLoading && user && !hasEditorialFeature) {
      router.replace('/');
    }
  }, [user, isLoading, hasEditorialFeature, router]);

  if (isLoading || !user || !hasEditorialFeature) {
    return (
      <DefaultLayout metadata={{ title: 'Painel editorial' }}>
        <div className="space-y-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Painel editorial</h1>
          {isLoading || !user ? <p className="text-sm text-muted-foreground">Carregando...</p> : null}
        </div>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Painel editorial' }}>
      <EditorialPanel />
    </DefaultLayout>
  );
}

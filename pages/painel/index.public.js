import { useRouter } from 'next/router';
import { useEffect } from 'react';

import { DefaultLayout, EditorialPanel, Heading } from '@/TabNewsUI';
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
    // Redirecionamentos só em efeito colateral, nunca durante o render (BUG-020).
    if (!isLoading && user && !hasEditorialFeature) {
      router.replace('/');
    }
  }, [user, isLoading, hasEditorialFeature, router]);

  if (isLoading || !user || !hasEditorialFeature) {
    return (
      <DefaultLayout metadata={{ title: 'Painel editorial' }}>
        <Heading as="h1">Painel editorial</Heading>
        {isLoading || !user ? <Heading as="p">Carregando...</Heading> : null}
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Painel editorial' }}>
      <EditorialPanel />
    </DefaultLayout>
  );
}

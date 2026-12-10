import { useRouter } from 'next/router';
import { useEffect } from 'react';

import editorialPanel from '@/EditorialPanel';
import { Heading } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

export default function PainelPage() {
  const router = useRouter();
  const { user, isLoading } = useUser();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login?redirect=/painel');
    }
  }, [user, isLoading, router]);

  if (isLoading || user === null) {
    return <Heading>Carregando...</Heading>;
  }

  if (!user) {
    return null;
  }

  const hasEditorialFeature = user.features.some((f) =>
    ['create:content:news', 'review:content', 'publish:content'].includes(f),
  );
  if (!hasEditorialFeature) {
    router.replace('/');
    return null;
  }

  return editorialPanel;
}

import { useState } from 'react';
import useSWR from 'swr';

import { Box, Button, Flash, Heading, Link, TabNav, Text } from '@/TabNewsUI';
import { createErrorMessage } from 'pages/interface';
import { useUser } from 'pages/interface';

// Abas: Revisão, Agendadas, Publicadas
const STATUS_FILTERS = ['in_review', 'scheduled', 'published'];

const QUEUE_LABELS = {
  in_review: 'Revisão',
  scheduled: 'Agendadas',
  published: 'Publicadas',
};

export default function EditorialPanel() {
  const { data: queue, isLoading, mutate } = useSWR('/api/v1/editorial/contents', {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });

  const { user, isLoading: userLoading } = useUser();
  const [activeTab, setActiveTab] = useState('in_review');
  const [message, setMessage] = useState(null);

  const contentsByStatus = {
    in_review: (queue?.body ?? [])
      .filter((c) => c.status === 'in_review')
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)),
    scheduled: (queue?.body ?? [])
      .filter((c) => c.status === 'scheduled')
      .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)),
    published: (queue?.body ?? [])
      .filter((c) => c.status === 'published')
      .sort((a, b) => new Date(b.published_at) - new Date(a.published_at))
      .slice(0, 20),
  };

  const canPublish = user?.features?.includes('publish:content');
  const canReview = user?.features?.includes('review:content');

  async function handleAction(contentObject, status) {
    setMessage(null);

    const response = await fetch(`/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });

    const responseBody = await response.json();

    if (!response.ok) {
      setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
      return;
    }

    setMessage({ variant: 'success', text: `Conteúdo movido para "${status}".` });
    mutate();
  }

  if (userLoading) {
    return <Text>Carregando painel editorial...</Text>;
  }

  if (!user) {
    return <Flash variant="warning">Faça login para acessar o painel editorial.</Flash>;
  }

  const hasEditorialFeature = user.features.some((f) => ['create:content:news', 'review:content', 'publish:content'].includes(f));
  if (!hasEditorialFeature) {
    return <Flash variant="danger">Você não possui permissão para acessar o painel editorial.</Flash>;
  }

  const hasContent =
    contentsByStatus.in_review.length ||
    contentsByStatus.scheduled.length ||
    contentsByStatus.published.length;

  const queueCounts = {
    in_review: contentsByStatus.in_review.length,
    scheduled: contentsByStatus.scheduled.length,
    published: contentsByStatus.published.length,
  };

  return (
    <Box>
      <Heading as="h1" sx={{ width: '100%', mb: 3 }}>
        Painel Editorial
      </Heading>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 3 }}>
        <Link href="/painel/metricas">Métricas editoriais</Link>
        <Link href="/painel/anuncios">Gerenciar anúncios</Link>
      </Box>

      {message && <Flash variant={message.variant} sx={{ mb: 3 }}>{message.text}</Flash>}

      <TabNav variant="segmented" selected={activeTab} onSelect={setActiveTab}>
        <TabNav.Item value="in_review">Revisão ({queueCounts.in_review})</TabNav.Item>
        <TabNav.Item value="scheduled">Agendadas ({queueCounts.scheduled})</TabNav.Item>
        <TabNav.Item value="published">Publicadas ({queueCounts.published})</TabNav.Item>
      </TabNav>

      {isLoading ? (
        <Text sx={{ mt: 3 }}>Carregando fila de revisão...</Text>
      ) : !hasContent ? (
        <Box sx={{ mt: 3, p: 3, borderStyle: 'solid', borderWidth: 1, borderColor: 'border.muted', borderRadius: '6px' }}>
          <Text>Nenhum conteúdo na fila de {QUEUE_LABELS[activeTab]} no momento.</Text>
        </Box>
      ) : (
        <Box sx={{ mt: 3 }}>
          {contentsByStatus[activeTab].map((content) => (
            <Box
              key={content.id}
              sx={{
                mb: 3,
                p: 3,
                borderWidth: 1,
                borderStyle: 'solid',
                borderColor: 'border.default',
                borderRadius: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                <Box sx={{ flex: 1 }}>
                  <Heading as="h3" sx={{ fontSize: 1, mb: 1 }}>
                    <a href={`/${content.owner_username}/${content.slug}`}>{content.title}</a>
                  </Heading>
                  <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                    {content.owner_username} · {new Date(content.updated_at).toLocaleString('pt-BR') || 'recentemente'}
                  </Text>
                  {content.kind && <Text sx={{ fontSize: 0, mt: 1 }}>{content.kind}</Text>}
                </Box>
                <Text sx={{ fontSize: 0, color: 'fg.muted' }}>Economia</Text>
              </Box>

              <Box sx={{ display: 'flex', gap: 2 }}>
                {activeTab === 'in_review' && canReview && (
                  <>
                    <Button variant="primary" size="small" onClick={() => handleAction(content, 'published')}>
                      Aprovar
                    </Button>
                    <Button variant="default" size="small" onClick={() => handleAction(content, 'draft')}>
                      Devolver
                    </Button>
                  </>
                )}
                {activeTab === 'scheduled' && canPublish && (
                  <Button variant="primary" size="small" onClick={() => handleAction(content, 'published')}>
                    Publicar agora
                  </Button>
                )}
                <Box
                  as="a"
                  href={`/${content.owner_username}/${content.slug}`}
                  sx={{ ml: 'auto', color: 'fg.muted', cursor: 'pointer', textDecoration: 'none' }}
                >
                  Ver matéria
                </Box>
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

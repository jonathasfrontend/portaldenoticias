import { useState } from 'react';
import useSWR from 'swr';

import { Box, Button, Flash, Heading, Link, SegmentedControl, Text } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

// Abas do painel. Cada aba consome a fila editorial com o status próprio:
// a API devolve por padrão `draft/in_review/scheduled` e aceita
// `?status=published` para a aba de publicadas (BUG-006).
const QUEUE_LABELS = {
  in_review: 'Revisão',
  scheduled: 'Agendadas',
  published: 'Publicadas',
};

const TAB_KEYS = Object.keys(QUEUE_LABELS);

const KIND_LABELS = {
  news: 'Notícia',
  analysis: 'Análise',
  opinion: 'Opinião',
  tutorial: 'Tutorial',
};

const BODY_EXCERPT_LENGTH = 280;

function formatDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'data indisponível';
  }

  return date.toLocaleString('pt-BR');
}

function excerpt(value, maxLength = BODY_EXCERPT_LENGTH) {
  if (typeof value !== 'string') {
    return '';
  }

  const oneLine = value
    .replace(/[#>*_`~[\]()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return oneLine.length > maxLength ? `${oneLine.slice(0, maxLength)}…` : oneLine;
}

export default function EditorialPanel() {
  const { user, isLoading: userLoading } = useUser();
  const [activeTab, setActiveTab] = useState('in_review');
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Fila de trabalho (padrão da API) e lista de publicadas (consulta própria).
  const {
    data: queue,
    error: queueError,
    isLoading: queueLoading,
    mutate: mutateQueue,
  } = useSWR('/api/v1/editorial/contents', {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });

  const {
    data: publishedQueue,
    error: publishedError,
    isLoading: publishedLoading,
    mutate: mutatePublished,
  } = useSWR('/api/v1/editorial/contents?status=published', {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });

  const { data: sectionsData } = useSWR('/api/v1/sections', {
    revalidateOnFocus: false,
  });

  const sectionsById = new Map((sectionsData?.body ?? []).map((section) => [section.id, section]));

  const canReview = user?.features?.includes('review:content');
  const canPublish = user?.features?.includes('publish:content');

  const activeError = activeTab === 'published' ? publishedError : queueError;
  const activeIsLoading = activeTab === 'published' ? publishedLoading : queueLoading;

  const contentsByStatus = {
    in_review: (queue?.body ?? [])
      .filter((contentObject) => contentObject.status === 'in_review')
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)),
    scheduled: (queue?.body ?? [])
      .filter((contentObject) => contentObject.status === 'scheduled')
      .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)),
    published: (publishedQueue?.body ?? [])
      .sort((a, b) => new Date(b.published_at) - new Date(a.published_at))
      .slice(0, 20),
  };

  const queueCounts = {
    in_review: contentsByStatus.in_review.length,
    scheduled: contentsByStatus.scheduled.length,
    published: contentsByStatus.published.length,
  };

  async function handleAction(contentObject, status) {
    setMessage(null);
    setBusyId(contentObject.id);

    try {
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

      setMessage({
        variant: 'success',
        text: `Conteúdo "${contentObject.title}" movido para "${QUEUE_LABELS[status] ?? status}".`,
      });

      await Promise.all([mutateQueue(), mutatePublished()]);
    } catch (error) {
      setMessage({
        variant: 'danger',
        text: 'Não foi possível conectar ao TabNews. Verifique sua conexão e tente novamente.',
      });
    } finally {
      setBusyId(null);
    }
  }

  if (userLoading) {
    return <Text>Carregando painel editorial...</Text>;
  }

  if (!user) {
    return <Flash variant="warning">Faça login para acessar o painel editorial.</Flash>;
  }

  const hasEditorialFeature = user.features.some((feature) =>
    ['create:content:news', 'review:content', 'publish:content'].includes(feature),
  );

  if (!hasEditorialFeature) {
    return <Flash variant="danger">Você não possui permissão para acessar o painel editorial.</Flash>;
  }

  return (
    <Box sx={{ width: '100%' }}>
      <Heading as="h1" sx={{ mb: 3 }}>
        Painel Editorial
      </Heading>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, mb: 3 }}>
        <Link href="/painel/metricas">Métricas editoriais</Link>
        <Link href="/painel/anuncios">Gerenciar anúncios</Link>
      </Box>

      {message && (
        <Flash variant={message.variant} sx={{ mb: 3 }}>
          {message.text}
        </Flash>
      )}

      <SegmentedControl aria-label="Fila editorial" sx={{ mb: 3 }}>
        {TAB_KEYS.map((tabKey) => (
          <SegmentedControl.Button key={tabKey} selected={activeTab === tabKey} onClick={() => setActiveTab(tabKey)}>
            {QUEUE_LABELS[tabKey]} ({queueCounts[tabKey]})
          </SegmentedControl.Button>
        ))}
      </SegmentedControl>

      {activeError ? (
        <Flash variant="danger" sx={{ mb: 3 }}>
          Não foi possível carregar a fila: {createErrorMessage(activeError)}
        </Flash>
      ) : activeIsLoading ? (
        <Text>Carregando fila de {QUEUE_LABELS[activeTab].toLowerCase()}...</Text>
      ) : contentsByStatus[activeTab].length === 0 ? (
        <Box
          sx={{ mt: 3, p: 3, borderStyle: 'solid', borderWidth: 1, borderColor: 'border.muted', borderRadius: '6px' }}>
          <Text>Nenhum conteúdo na fila de {QUEUE_LABELS[activeTab]} no momento.</Text>
        </Box>
      ) : (
        <Box sx={{ mt: 3 }}>
          {contentsByStatus[activeTab].map((contentObject) => {
            const section = sectionsById.get(contentObject.section_id);
            const isBusy = busyId === contentObject.id;
            const canOpen = contentObject.status === 'published';

            return (
              <Box
                key={contentObject.id}
                sx={{
                  mb: 3,
                  p: 3,
                  borderStyle: 'solid',
                  borderWidth: 1,
                  borderColor: 'border.default',
                  borderRadius: '6px',
                }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'baseline' }}>
                  <Link href={`/${contentObject.owner_username}`}>{contentObject.owner_username}</Link>
                  <Text sx={{ color: 'fg.muted' }}>· {formatDateTime(contentObject.updated_at)}</Text>
                  {contentObject.kind && (
                    <Text sx={{ color: 'fg.muted' }}>· {KIND_LABELS[contentObject.kind] ?? contentObject.kind}</Text>
                  )}
                  <Text sx={{ color: 'fg.muted', ml: 'auto' }}>· {section?.name ?? 'Sem editoria definida'}</Text>
                </Box>

                <Heading as="h2" sx={{ fontSize: 2, mt: 2, mb: 1 }}>
                  {contentObject.title ?? '(sem título)'}
                </Heading>

                {contentObject.status === 'scheduled' && contentObject.scheduled_at && (
                  <Text sx={{ display: 'block', color: 'fg.muted', mb: 1 }}>
                    Agendada para {formatDateTime(contentObject.scheduled_at)}
                  </Text>
                )}

                {contentObject.body && (
                  <Text as="p" sx={{ color: 'fg.muted', mb: 2 }}>
                    {excerpt(contentObject.body)}
                  </Text>
                )}

                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                  {activeTab === 'in_review' && canReview && (
                    <Button
                      variant="primary"
                      size="small"
                      disabled={isBusy}
                      onClick={() => handleAction(contentObject, 'published')}>
                      {isBusy ? 'Movendo...' : 'Aprovar e publicar'}
                    </Button>
                  )}

                  {activeTab === 'scheduled' && canPublish && (
                    <Button
                      variant="primary"
                      size="small"
                      disabled={isBusy}
                      onClick={() => handleAction(contentObject, 'published')}>
                      {isBusy ? 'Movendo...' : 'Publicar agora'}
                    </Button>
                  )}

                  {activeTab === 'in_review' && canPublish && (
                    <Button size="small" disabled={isBusy} onClick={() => handleAction(contentObject, 'draft')}>
                      Devolver para rascunho
                    </Button>
                  )}

                  {canOpen && <Link href={`/${contentObject.owner_username}/${contentObject.slug}`}>Ver matéria</Link>}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

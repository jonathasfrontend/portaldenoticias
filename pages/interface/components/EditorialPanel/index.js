// @ts-check

import { useState } from 'react';
import useSWR from 'swr';

import { Box, Button, Flash, Heading, Link, SegmentedControl, Text, Viewer } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

/** @typedef {import('models/contracts/editorial.js').EditorialContent} EditorialContent */
/** @typedef {import('models/contracts/editorial.js').EditorialContentList} EditorialContentList */
/** @typedef {{ id: string, created_at: string, editor_username: string }} Revision */
/** @typedef {'in_review'|'scheduled'|'published'} PanelTab */

// Abas do painel. Cada aba consome a fila editorial com o status próprio:
// a API devolve por padrão `draft/in_review/scheduled` e aceita
// `?status=published` para a aba de publicadas (BUG-006).
/** @type {Record<string, string>} */
const QUEUE_LABELS = {
  in_review: 'Revisão',
  scheduled: 'Agendadas',
  published: 'Publicadas',
};

const TAB_KEYS = /** @type {PanelTab[]} */ (Object.keys(QUEUE_LABELS));

const KIND_LABELS = {
  news: 'Notícia',
  analysis: 'Análise',
  opinion: 'Opinião',
  tutorial: 'Tutorial',
};

const BODY_EXCERPT_LENGTH = 280;

/** @param {string} value */
function formatDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'data indisponível';
  }

  return date.toLocaleString('pt-BR');
}

/** @param {string} value @param {number} [maxLength] */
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
  const { user, isLoading: userLoading } = /** @type {{ user: { features: string[] } | null, isLoading: boolean }} */ (
    useUser()
  );
  const [activeTab, setActiveTab] = useState(/** @type {PanelTab} */ ('in_review'));
  const [message, setMessage] = useState(/** @type {{ variant: string, text: string } | null} */ (null));
  const [busyId, setBusyId] = useState(/** @type {string | null} */ (null));
  // P1.1 — revisão real: corpo completo + histórico por item, sob demanda.
  const [expandedId, setExpandedId] = useState(/** @type {string | null} */ (null));
  const [revisionsById, setRevisionsById] = useState(/** @type {Record<string, Revision[]>} */ ({}));
  const [revisionsLoadingId, setRevisionsLoadingId] = useState(/** @type {string | null} */ (null));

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

  const sectionsById = new Map(
    (sectionsData?.body ?? []).map(
      (/** @type {{ id: string, name: string }} */ section) =>
        /** @type {[string, { id: string, name: string }]} */ ([section.id, section]),
    ),
  );

  const canReview = user?.features?.includes('review:content');
  const canPublish = user?.features?.includes('publish:content');

  const activeError = activeTab === 'published' ? publishedError : queueError;
  const activeIsLoading = activeTab === 'published' ? publishedLoading : queueLoading;

  /** @type {EditorialContentList} */
  const queueContents = queue?.body ?? [];
  /** @type {EditorialContentList} */
  const publishedContents = publishedQueue?.body ?? [];

  const contentsByStatus = {
    in_review: queueContents
      .filter((contentObject) => contentObject.status === 'in_review')
      .sort((a, b) => /** @type {any} */ (new Date(b.updated_at)) - /** @type {any} */ (new Date(a.updated_at))),
    scheduled: queueContents
      .filter((contentObject) => contentObject.status === 'scheduled')
      .sort(
        (a, b) =>
          /** @type {any} */ (new Date(/** @type {any} */ (a.scheduled_at))) -
          /** @type {any} */ (new Date(/** @type {any} */ (b.scheduled_at))),
      ),
    published: publishedContents
      .sort(
        (a, b) =>
          /** @type {any} */ (new Date(/** @type {any} */ (b.published_at))) -
          /** @type {any} */ (new Date(/** @type {any} */ (a.published_at))),
      )
      .slice(0, 20),
  };

  const queueCounts = {
    in_review: contentsByStatus.in_review.length,
    scheduled: contentsByStatus.scheduled.length,
    published: contentsByStatus.published.length,
  };

  /** @param {EditorialContent} contentObject */
  async function handleToggleBody(contentObject) {
    if (expandedId === contentObject.id) {
      setExpandedId(null);
      return;
    }

    setExpandedId(contentObject.id);

    if (revisionsById[contentObject.id] || !canReview) {
      return;
    }

    setRevisionsLoadingId(contentObject.id);

    try {
      const response = await fetch(`/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}/revisions`);

      if (response.ok) {
        const revisions = await response.json();
        setRevisionsById((old) => ({ ...old, [contentObject.id]: revisions }));
      }
    } catch {
      // Histórico é acessório: falha de rede não bloqueia a leitura do corpo.
    } finally {
      setRevisionsLoadingId(null);
    }
  }

  /** @param {EditorialContent} contentObject @param {string} status */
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

  const hasEditorialFeature = user.features.some((/** @type {string} */ feature) =>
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
        <Link href="/painel/capa">Capa da home</Link>
        <Link href="/painel/editorias">Editorias</Link>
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
                  <>
                    <Text as="p" sx={{ color: 'fg.muted', mb: 2 }}>
                      {excerpt(contentObject.body)}
                    </Text>

                    <Button
                      type="button"
                      size="small"
                      variant="invisible"
                      sx={{ mb: 2, ml: -2 }}
                      onClick={() => handleToggleBody(contentObject)}>
                      {expandedId === contentObject.id ? 'Ocultar corpo e histórico' : 'Ver corpo e histórico'}
                    </Button>

                    {expandedId === contentObject.id && (
                      <Box
                        sx={{
                          p: 3,
                          mb: 2,
                          borderWidth: 1,
                          borderStyle: 'solid',
                          borderColor: 'border.default',
                          borderRadius: '6px',
                        }}>
                        <Viewer value={contentObject.body} clobberPrefix={`${contentObject.owner_username}-content-`} />

                        {canReview && (
                          <Box
                            sx={{
                              mt: 3,
                              borderTopStyle: 'solid',
                              borderTopWidth: 1,
                              borderTopColor: 'border.default',
                              pt: 2,
                            }}>
                            <Text sx={{ fontWeight: 'semibold', display: 'block', mb: 1 }}>Histórico de revisões</Text>
                            {revisionsLoadingId === contentObject.id ? (
                              <Text sx={{ color: 'fg.muted' }}>Carregando histórico...</Text>
                            ) : (revisionsById[contentObject.id] ?? []).length === 0 ? (
                              <Text sx={{ color: 'fg.muted' }}>Nenhuma revisão registrada ainda.</Text>
                            ) : (
                              <Box as="ul" sx={{ m: 0, pl: 4 }}>
                                {(revisionsById[contentObject.id] ?? []).map((revision) => (
                                  <Box as="li" key={revision.id} sx={{ mb: 1 }}>
                                    <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                                      {formatDateTime(revision.created_at)} — edição de {revision.editor_username}
                                    </Text>
                                  </Box>
                                ))}
                              </Box>
                            )}
                          </Box>
                        )}
                      </Box>
                    )}
                  </>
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

import { useState } from 'react';
import useSWR from 'swr';

import { Link, Viewer } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Card, CardContent } from '@/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/ui/tabs';
import { createErrorMessage, useUser } from 'pages/interface';

/** @typedef {import('models/contracts/editorial.js').EditorialContent} EditorialContent */
/** @typedef {import('models/contracts/editorial.js').EditorialContentList} EditorialContentList */
/** @typedef {{ id: string, created_at: string, editor_username: string }} Revision */
/** @typedef {'in_review'|'scheduled'|'published'} PanelTab */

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
  const [message, setMessage] = useState(
    /** @type {{ variant: 'success' | 'destructive', text: string } | null} */ (null),
  );
  const [busyId, setBusyId] = useState(/** @type {string | null} */ (null));
  const [expandedId, setExpandedId] = useState(/** @type {string | null} */ (null));
  const [revisionsById, setRevisionsById] = useState(/** @type {Record<string, Revision[]>} */ ({}));
  const [revisionsLoadingId, setRevisionsLoadingId] = useState(/** @type {string | null} */ (null));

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
      // Histórico é acessório.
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
        setMessage({ variant: 'destructive', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({
        variant: 'success',
        text: `Conteúdo "${contentObject.title}" movido para "${QUEUE_LABELS[status] ?? status}".`,
      });

      await Promise.all([mutateQueue(), mutatePublished()]);
    } catch {
      setMessage({
        variant: 'destructive',
        text: 'Não foi possível conectar ao TabNews. Verifique sua conexão e tente novamente.',
      });
    } finally {
      setBusyId(null);
    }
  }

  if (userLoading) {
    return <p className="text-sm text-muted-foreground">Carregando painel editorial...</p>;
  }

  if (!user) {
    return (
      <Alert>
        <AlertDescription>Faça login para acessar o painel editorial.</AlertDescription>
      </Alert>
    );
  }

  const hasEditorialFeature = user.features.some((/** @type {string} */ feature) =>
    ['create:content:news', 'review:content', 'publish:content'].includes(feature),
  );

  if (!hasEditorialFeature) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Você não possui permissão para acessar o painel editorial.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="w-full">
      <h1 className="mb-3 font-display text-3xl font-semibold tracking-tight">Painel Editorial</h1>

      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        <Link href="/painel/metricas">Métricas editoriais</Link>
        <Link href="/painel/capa">Capa da home</Link>
        <Link href="/painel/editorias">Editorias</Link>
        <Link href="/painel/anuncios">Gerenciar anúncios</Link>
      </div>

      {message && (
        <Alert variant={message.variant === 'destructive' ? 'destructive' : 'default'} className="mb-4">
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(/** @type {PanelTab} */ (value))} className="mb-4">
        <TabsList aria-label="Fila editorial">
          {TAB_KEYS.map((tabKey) => (
            <TabsTrigger key={tabKey} value={tabKey} onClick={() => setActiveTab(tabKey)}>
              {QUEUE_LABELS[tabKey]} ({queueCounts[tabKey]})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {activeError ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>Não foi possível carregar a fila: {createErrorMessage(activeError)}</AlertDescription>
        </Alert>
      ) : activeIsLoading ? (
        <p className="text-sm text-muted-foreground">Carregando fila de {QUEUE_LABELS[activeTab].toLowerCase()}...</p>
      ) : contentsByStatus[activeTab].length === 0 ? (
        <Card className="mt-3">
          <CardContent className="p-4 text-sm text-muted-foreground">
            Nenhum conteúdo na fila de {QUEUE_LABELS[activeTab]} no momento.
          </CardContent>
        </Card>
      ) : (
        <div className="mt-3 space-y-3">
          {contentsByStatus[activeTab].map((contentObject) => {
            const section = sectionsById.get(contentObject.section_id);
            const isBusy = busyId === contentObject.id;
            const canOpen = contentObject.status === 'published';

            return (
              <Card key={contentObject.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-baseline gap-2 text-sm">
                    <Link href={`/${contentObject.owner_username}`}>{contentObject.owner_username}</Link>
                    <span className="text-muted-foreground">• {formatDateTime(contentObject.updated_at)}</span>
                    {contentObject.kind && (
                      <span className="text-muted-foreground">
                        • {KIND_LABELS[contentObject.kind] ?? contentObject.kind}
                      </span>
                    )}
                    <span className="ml-auto text-muted-foreground">• {section?.name ?? 'Sem editoria definida'}</span>
                  </div>

                  <h2 className="font-display text-xl font-semibold tracking-tight">
                    {contentObject.title ?? '(sem título)'}
                  </h2>

                  {contentObject.status === 'scheduled' && contentObject.scheduled_at && (
                    <p className="text-sm text-muted-foreground">
                      Agendada para {formatDateTime(contentObject.scheduled_at)}
                    </p>
                  )}

                  {contentObject.body && (
                    <>
                      <p className="text-sm text-muted-foreground">{excerpt(contentObject.body)}</p>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="-ml-2"
                        onClick={() => handleToggleBody(contentObject)}>
                        {expandedId === contentObject.id ? 'Ocultar corpo e histórico' : 'Ver corpo e histórico'}
                      </Button>

                      {expandedId === contentObject.id && (
                        <div className="rounded-md border border-border p-3">
                          <Viewer
                            value={contentObject.body}
                            clobberPrefix={`${contentObject.owner_username}-content-`}
                          />

                          {canReview && (
                            <div className="mt-3 border-t border-border pt-2">
                              <p className="mb-1 text-sm font-semibold">Histórico de revisões</p>
                              {revisionsLoadingId === contentObject.id ? (
                                <p className="text-sm text-muted-foreground">Carregando histórico...</p>
                              ) : (revisionsById[contentObject.id] ?? []).length === 0 ? (
                                <p className="text-sm text-muted-foreground">Nenhuma revisão registrada ainda.</p>
                              ) : (
                                <ul className="m-0 list-disc pl-5">
                                  {(revisionsById[contentObject.id] ?? []).map((revision) => (
                                    <li key={revision.id} className="mb-1">
                                      <span className="text-xs text-muted-foreground">
                                        {formatDateTime(revision.created_at)} — edição de {revision.editor_username}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {activeTab === 'in_review' && canReview && (
                      <Button size="sm" disabled={isBusy} onClick={() => handleAction(contentObject, 'published')}>
                        {isBusy ? 'Movendo...' : 'Aprovar e publicar'}
                      </Button>
                    )}

                    {activeTab === 'scheduled' && canPublish && (
                      <Button size="sm" disabled={isBusy} onClick={() => handleAction(contentObject, 'published')}>
                        {isBusy ? 'Movendo...' : 'Publicar agora'}
                      </Button>
                    )}

                    {activeTab === 'in_review' && canPublish && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleAction(contentObject, 'draft')}>
                        Devolver para rascunho
                      </Button>
                    )}

                    {canOpen && (
                      <Link href={`/${contentObject.owner_username}/${contentObject.slug}`}>Ver matéria</Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

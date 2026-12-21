import { isTrustedDomain } from '@tabnews/helpers';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';

import SchedulePicker from '@/SchedulePicker';
import {
  ButtonWithLoader,
  CharacterCount,
  ContentTagsField,
  Editor,
  EditorialBadge,
  HeroCard,
  Link,
  parseTagsInput,
  PastTime,
  PaywallGate,
  ReadTime,
  Tooltip,
  VideoEmbed,
} from '@/TabNewsUI';
import { KebabHorizontalIcon, LinkIcon, PencilIcon, ShareIcon, TrashIcon } from '@/TabNewsUI/icons';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Checkbox } from '@/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/dropdown-menu';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { Textarea } from '@/ui/textarea';
import useConfirm from '@/useConfirm';
import webserver from 'infra/webserver';
import { createErrorMessage, isValidJsonString, processNdJsonStream, useUser } from 'pages/interface';

const CONTENT_TITLE_PLACEHOLDER_EXAMPLES = [
  'e.g. Nova versão do Python é anunciada com melhorias de desempenho',
  'e.g. Desafios ao empreender como desenvolvedor',
  'e.g. Como funciona o conceito de ownership em Rust',
  'e.g. 5 livros fundamentais para desenvolvedores',
  'e.g. Como os jogos de Atari eram desenvolvidos',
  'e.g. Ferramentas para melhorar sua produtividade',
  'e.g. Como renomear uma branch local no Git?',
];

const BODY_MAX_LENGTH = 20_000;

export default function Content({ content, isPageRootOwner, mode = 'view', rootContent, viewFrame = false }) {
  const [componentMode, setComponentMode] = useState(mode);
  const [contentObject, setContentObject] = useState(content);
  const { user } = useUser();

  useEffect(() => {
    setComponentMode(mode);
  }, [mode]);

  useEffect(() => {
    setContentObject((contentObject) => {
      return { ...contentObject, ...content };
    });
  }, [content]);

  const localStorageKey = useMemo(() => {
    if (contentObject?.id) {
      return `content-edit-${contentObject.id}`;
    } else if (contentObject?.parent_id) {
      return `content-new-parent-${contentObject.parent_id}`;
    } else {
      return `content-new`;
    }
  }, [contentObject]);

  useEffect(() => {
    if (user && contentObject?.owner_id === user.id) {
      const localStorageContent = localStorage.getItem(localStorageKey);
      if (isValidJsonString(localStorageContent)) {
        setComponentMode('edit');
      }
    }
  }, [localStorageKey, user, contentObject]);

  if (componentMode === 'view') {
    return (
      <ViewMode
        setComponentMode={setComponentMode}
        contentObject={contentObject}
        isPageRootOwner={isPageRootOwner}
        viewFrame={viewFrame}
      />
    );
  } else if (componentMode === 'compact') {
    return <CompactMode setComponentMode={setComponentMode} contentObject={contentObject} rootContent={rootContent} />;
  } else if (componentMode === 'edit') {
    return (
      <EditMode
        contentObject={contentObject}
        setComponentMode={setComponentMode}
        setContentObject={setContentObject}
        localStorageKey={localStorageKey}
      />
    );
  } else if (componentMode === 'deleted') {
    return <DeletedMode viewFrame={viewFrame} />;
  }
}

function ViewModeOptionsMenu({ onDelete, onComponentModeChange }) {
  return (
    <div className="relative min-w-[28px]">
      <div className="absolute right-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar conteúdo">
              <KebabHorizontalIcon size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onComponentModeChange('edit')}>
              <PencilIcon size={14} />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
              <TrashIcon size={14} />
              Apagar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function ViewMode({ setComponentMode, contentObject, isPageRootOwner, viewFrame }) {
  const { user, fetchUser } = useUser();
  const [globalErrorMessage, setGlobalErrorMessage] = useState(null);
  const confirm = useConfirm();

  const handleClickDelete = async () => {
    const confirmDelete = await confirm({
      title: 'Você tem certeza?',
      content: 'Deseja realmente apagar essa publicação?',
      cancelButtonContent: 'Cancelar',
      confirmButtonContent: 'Sim',
    });

    if (!confirmDelete) return;

    const data = {
      status: 'deleted',
    };

    const response = await fetch(`/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    const responseBody = await response.json();

    fetchUser();

    if (response.status === 200) {
      setComponentMode('deleted');
    } else {
      setGlobalErrorMessage({ error: responseBody });
    }
  };

  const isOptionsMenuVisible = user?.id === contentObject.owner_id || user?.features?.includes('update:content:others');

  return (
    <article
      id={`${contentObject.owner_username}-${contentObject.slug}`}
      className={
        viewFrame
          ? 'flex w-full flex-col gap-2 break-words rounded-md border border-border p-6'
          : 'flex w-full flex-col gap-2 break-words'
      }>
      <div>
        {globalErrorMessage && <ErrorMessage {...globalErrorMessage} className="mb-4" />}

        <div className="flex justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
            <address className="inline-flex rounded-md border border-border bg-muted px-2 py-1 not-italic">
              <Link href={`/${contentObject.owner_username}`}>{contentObject.owner_username}</Link>
            </address>
            <span className="inline-flex items-center gap-1">
              {isPageRootOwner && (
                <Tooltip text="Autor do conteúdo principal da página" direction="n">
                  <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs">
                    Autor
                  </span>
                </Tooltip>
              )}
              {contentObject.type === 'ad' && (
                <Tooltip text="Patrocinado com TabCash" direction="n">
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                    Patrocinado
                  </span>
                </Tooltip>
              )}
            </span>
            {!contentObject.parent_id && (
              <>
                <ReadTime text={contentObject.body} />
                <span>·</span>
              </>
            )}
            <Link
              href={`/${contentObject.owner_username}/${contentObject.slug}`}
              prefetch={false}
              className="text-xs text-muted-foreground">
              <PastTime direction="n" date={contentObject.published_at} />
            </Link>
          </div>
          {isOptionsMenuVisible && (
            <ViewModeOptionsMenu onComponentModeChange={setComponentMode} onDelete={handleClickDelete} />
          )}
        </div>

        {!contentObject.parent_id && contentObject.kind && (
          <div className="mb-2 mt-2">
            <EditorialBadge kind={contentObject.kind} />
          </div>
        )}

        {!contentObject.parent_id && contentObject.title && (
          <h1 className="overflow-auto break-words font-display text-3xl font-semibold tracking-tight md:text-4xl">
            {contentObject.title}
          </h1>
        )}

        {!contentObject.parent_id && (
          <HeroCard
            imageUrl={contentObject.hero_image_url}
            imageAlt={contentObject.hero_image_alt}
            caption={contentObject.caption}
            credit={contentObject.credit}
            subtitle={contentObject.subtitle}
          />
        )}
      </div>
      <div className="overflow-hidden">
        {!contentObject.parent_id && contentObject.embed_url && (
          <VideoEmbed src={contentObject.embed_url} title={contentObject.title} />
        )}
        <PaywallGate
          body={contentObject.body}
          clobberPrefix={`${contentObject.owner_username}-content-`}
          isPremium={contentObject.is_premium === true}
          fullBodyUrl={`/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}/full`}
        />
      </div>
      {contentObject.source_url && (
        <p className="break-all font-semibold">
          <LinkIcon size={16} className="mr-1 inline align-text-bottom" /> Fonte:{' '}
          <Link
            href={contentObject.source_url}
            rel={isTrustedDomain(contentObject.source_url) ? undefined : 'nofollow'}>
            {contentObject.source_url}
          </Link>
        </p>
      )}
    </article>
  );
}

function EditMode({ contentObject, setContentObject, setComponentMode, localStorageKey }) {
  const { user, fetchUser } = useUser();
  const router = useRouter();
  const [globalErrorMessage, setGlobalErrorMessage] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [errorObject, setErrorObject] = useState(undefined);
  const [newData, setNewData] = useState({
    title: contentObject?.title || '',
    body: contentObject?.body || '',
    source_url: contentObject?.source_url || '',
    embed_url: contentObject?.embed_url || '',
    variant: contentObject?.variant || '',
    isSponsoredContent: contentObject?.type === 'ad',
    // Campos editoriais (Fase 0B/1): preenchidos a partir do conteúdo quando
    // existente; a UI editorial só os exibe para quem tem papel na redação.
    isNewsType: contentObject?.type === 'news',
    kind: contentObject?.kind || '',
    section_id: contentObject?.section_id || '',
    hero_image_url: contentObject?.hero_image_url || '',
    hero_image_alt: contentObject?.hero_image_alt || '',
    caption: contentObject?.caption || '',
    credit: contentObject?.credit || '',
    subtitle: contentObject?.subtitle || '',
    summary: contentObject?.summary || '',
    is_breaking: contentObject?.is_breaking ?? false,
    is_live: contentObject?.is_live ?? false,
    tags: '',
    editorial_priority:
      contentObject?.editorial_priority !== null && contentObject?.editorial_priority !== undefined
        ? String(contentObject.editorial_priority)
        : '',
  });

  // Campos editoriais ficam visíveis para quem participa da redação
  // (`create:content:news`) ou publica (`publish:content`).
  const canEditEditorial = Boolean(
    user?.features?.some((feature) => ['create:content:news', 'publish:content'].includes(feature)),
  );
  const canPublishContent = Boolean(user?.features?.includes('publish:content'));

  const confirm = useConfirm();

  const [titlePlaceholder, setTitlePlaceholder] = useState('');
  const [scheduledAt, setScheduledAt] = useState(contentObject?.scheduled_at || '');
  const [showSchedule, setShowSchedule] = useState(false);

  useEffect(() => {
    const loadLocalStorage = (oldData) => {
      const data = localStorage.getItem(localStorageKey);

      if (!isValidJsonString(data)) {
        localStorage.removeItem(localStorageKey);
        return oldData;
      }

      return JSON.parse(data);
    };

    setNewData((data) => loadLocalStorage(data));

    function onFocus() {
      setNewData((oldData) => loadLocalStorage(oldData));
    }

    addEventListener('focus', onFocus);
    return () => removeEventListener('focus', onFocus);
  }, [localStorageKey]);

  useEffect(() => {
    setTitlePlaceholder(randomTitlePlaceholder());
  }, []);

  const handleSubmit = useCallback(
    async (event, action = 'published') => {
      event.preventDefault();
      if (!user) {
        router.push(`/login?redirect=${router.asPath}`);
        return;
      }

      // Fluxo editorial (Fase 1, Item 2): rascunho, revisão, agendado e
      // publicado. O agendamento exige data escolhida no SchedulePicker.
      if (action === 'scheduled' && !scheduledAt) {
        setGlobalErrorMessage({
          error: { message: 'Escolha data e hora para agendar a publicação.' },
        });
        return;
      }

      if (newData.hero_image_url && !newData.hero_image_alt) {
        setErrorObject({
          message: 'Informe o texto alternativo da imagem de capa.',
          key: 'hero_image_alt',
        });
        return;
      }

      const confirmBodyValue =
        newData.body.split(/[a-z]{5,}/i, 6).length < 6
          ? await confirm({
              title: 'Tem certeza que deseja publicar essa mensagem curta?',
              content: (
                <Alert variant="warning">
                  <AlertDescription>
                    ⚠ Atenção: Pedimos encarecidamente que{' '}
                    <Link href="https://www.tabnews.com.br/filipedeschamps/tentando-construir-um-pedaco-de-internet-mais-massa">
                      leia isso antes
                    </Link>{' '}
                    de fazer essa publicação.
                  </AlertDescription>
                </Alert>
              ),
              cancelButtonContent: 'Cancelar',
              confirmButtonContent: 'Publicar',
              confirmButtonType: 'danger',
            })
          : true;

      if (!confirmBodyValue) return;

      setIsPosting(true);
      setErrorObject(undefined);

      const title = newData.title;
      const body = newData.body;
      const sourceUrl = newData.source_url;

      const requestMethod = contentObject?.id ? 'PATCH' : 'POST';
      const requestUrl = contentObject?.id
        ? `/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}`
        : `/api/v1/contents`;
      const requestBody = {
        status: action,
      };

      // `type` só é definido na criação: o PATCH não altera o tipo (o modelo
      // não o aceita em update) e o fluxo comunitário continua enviando
      // `content` por padrão.
      if (!contentObject?.id) {
        requestBody.type = newData.isSponsoredContent ? 'ad' : newData.isNewsType ? 'news' : 'content';
      }

      if (title || contentObject?.title) {
        requestBody.title = title;
      }

      if (body || contentObject?.body) {
        requestBody.body = body;
      }

      if (sourceUrl || contentObject?.source_url) {
        requestBody.source_url = sourceUrl || null;
      }

      if (newData.embed_url || contentObject?.embed_url) {
        requestBody.embed_url = newData.embed_url || null;
      }

      if (newData.variant || contentObject?.variant) {
        requestBody.variant = newData.variant || null;
      }

      if (contentObject?.parent_id) {
        requestBody.parent_id = contentObject.parent_id;
      }

      // Campos editoriais: só entram no payload para quem edita conteúdo
      // raiz; campos limpos são enviados como null para zerar no banco.
      if (!contentObject?.parent_id) {
        if (newData.kind || contentObject?.kind) {
          requestBody.kind = newData.kind || null;
        }

        if (newData.section_id || contentObject?.section_id) {
          requestBody.section_id = newData.section_id || null;
        }

        if (newData.hero_image_url || contentObject?.hero_image_url) {
          requestBody.hero_image_url = newData.hero_image_url || null;
        }

        if (newData.hero_image_alt || contentObject?.hero_image_alt) {
          requestBody.hero_image_alt = newData.hero_image_alt || null;
        }

        if (newData.caption || contentObject?.caption) {
          requestBody.caption = newData.caption || null;
        }

        if (newData.credit || contentObject?.credit) {
          requestBody.credit = newData.credit || null;
        }

        if (newData.subtitle || contentObject?.subtitle) {
          requestBody.subtitle = newData.subtitle || null;
        }

        if (newData.summary || contentObject?.summary) {
          requestBody.summary = newData.summary || null;
        }

        // Cobertura ao vivo: false explícito desliga (ex.: matéria deixa de
        // ser live); quando nada marcado, nem sequer vai no payload.
        if (newData.is_live || contentObject?.is_live) {
          requestBody.is_live = Boolean(newData.is_live);
        }
      }

      // Campos restritos a quem pode publicar (gate server-side em
      // `authorization.filterInput`): só são enviados quando preenchidos.
      if (user.features?.includes('publish:content') && !contentObject?.parent_id) {
        if (newData.is_breaking) {
          requestBody.is_breaking = true;
        } else if (contentObject?.is_breaking) {
          requestBody.is_breaking = false;
        }

        if (newData.editorial_priority) {
          requestBody.editorial_priority = Number.parseInt(newData.editorial_priority, 10) || 0;
        } else if (contentObject?.editorial_priority) {
          requestBody.editorial_priority = 0;
        }
      }

      if (action === 'scheduled') {
        requestBody.scheduled_at = scheduledAt;
      }

      fetch(requestUrl, {
        method: requestMethod,
        headers: {
          Accept: 'application/json, application/x-ndjson',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })
        .then(processResponse)
        .catch(() => {
          setGlobalErrorMessage({
            error: { message: 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.' },
          });
          setIsPosting(false);
        });

      // Tags (P2.2): enviadas como segundo passo, após o conteúdo salvo.
      async function saveTags(savedContent) {
        if (!canEditEditorial || savedContent.parent_id) return;

        const tagNames = parseTagsInput(newData.tags);

        if (tagNames.length === 0) return;

        try {
          await fetch(`/api/v1/contents/${savedContent.owner_username}/${savedContent.slug}/tags`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: tagNames }),
          });
        } catch {
          // Conteúdo salvo; falha de tags é avisada sem desfazer o principal.
          setGlobalErrorMessage({
            error: { message: 'Conteúdo salvo, mas não foi possível salvar as tags.' },
          });
        }
      }

      function processResponse(response) {
        setGlobalErrorMessage(undefined);
        fetchUser();

        if (response.ok) {
          localStorage.removeItem(localStorageKey);
        } else {
          setIsPosting(false);
        }

        processNdJsonStream(response.body, getResponseBodyCallback(response));
      }

      function getResponseBodyCallback(response) {
        if (response.status === 200) {
          return (responseBody) => {
            setContentObject(responseBody);
            setComponentMode('view');
            saveTags(responseBody);
          };
        }

        if (response.status === 201) {
          return (responseBody) => {
            if (responseBody.message) {
              setGlobalErrorMessage({ error: responseBody });
              console.error(responseBody);
              return;
            }

            if (!responseBody.parent_id) {
              localStorage.setItem('justPublishedNewRootContent', true);
              saveTags(responseBody);
              router.push(`/${responseBody.owner_username}/${responseBody.slug}`);
              return;
            }

            setContentObject(responseBody);
            setComponentMode('view');
          };
        }

        if (response.status === 400) {
          return (responseBody) => {
            setErrorObject(responseBody);

            if (responseBody.key === 'slug') {
              setGlobalErrorMessage({ error: responseBody, omitErrorId: true });
            }
          };
        }

        if (response.status >= 401) {
          return (responseBody) => {
            setGlobalErrorMessage({ error: responseBody });
          };
        }
      }
    },
    [
      canEditEditorial,
      confirm,
      contentObject,
      localStorageKey,
      newData,
      router,
      scheduledAt,
      setComponentMode,
      setContentObject,
      user,
      fetchUser,
    ],
  );

  const handleChange = useCallback(
    (event) => {
      setErrorObject(undefined);
      setNewData((oldData) => {
        const value =
          event.target?.name === 'isSponsoredContent' ? event.target.checked : (event.target?.value ?? event);
        const newData = { ...oldData, [event.target?.name || 'body']: value };
        localStorage.setItem(localStorageKey, JSON.stringify(newData));
        return newData;
      });
    },
    [localStorageKey],
  );

  const handleCancel = useCallback(async () => {
    const confirmCancel =
      newData.title || newData.body || newData.source_url
        ? await confirm({
            title: 'Tem certeza que deseja sair da edição?',
            content: 'Os dados não salvos serão perdidos.',
            cancelButtonContent: 'Cancelar',
            confirmButtonContent: 'Sim',
          })
        : true;

    if (!confirmCancel) return;

    setErrorObject(undefined);
    localStorage.removeItem(localStorageKey);
    const isPublished = contentObject?.status === 'published';
    const isChild = !!contentObject?.parent_id;
    if (isPublished) {
      setComponentMode('view');
    } else if (isChild) {
      setComponentMode('compact');
    } else if (router) {
      router.push('/');
    }
  }, [confirm, contentObject, localStorageKey, newData, router, setComponentMode]);

  const onKeyDown = useCallback(
    (event) => {
      if (isPosting) return;
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        handleSubmit(event);
      } else if (event.key === 'Escape') {
        handleCancel();
      }
    },
    [handleCancel, handleSubmit, isPosting],
  );

  return (
    <div className="mb-4 w-full">
      <form onSubmit={handleSubmit} className="w-full" noValidate>
        <div className="flex flex-col gap-4">
          {globalErrorMessage && <ErrorMessage {...globalErrorMessage} />}

          {!contentObject?.parent_id && (
            <div className="grid gap-2">
              <Label htmlFor="title">Título *</Label>
              <Input
                className="px-3"
                onChange={handleChange}
                onKeyDown={onKeyDown}
                name="title"
                id="title"
                autoCorrect="off"
                autoCapitalize="sentences"
                spellCheck={true}
                placeholder={titlePlaceholder}
                autoFocus={true}
                value={newData.title}
              />
              {errorObject?.key === 'title' && <p className="text-sm text-destructive">{errorObject.message}</p>}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="body">
              {contentObject?.parent_id ? 'Seu comentário' : 'Corpo da publicação'}
              {!contentObject?.parent_id ? ' *' : ''}
            </Label>
            <Editor
              isInvalid={errorObject?.key === 'body' || newData.body.length > BODY_MAX_LENGTH}
              value={newData.body}
              onChange={handleChange}
              onKeyDown={onKeyDown}
              initialHeight={!contentObject?.parent_id ? 'calc(100vh - 410px)' : undefined}
              clobberPrefix={`${contentObject?.owner_username ?? user?.username}-content-`}
            />
            <div className="flex w-full">
              {errorObject?.key === 'body' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              <CharacterCount maxLength={BODY_MAX_LENGTH} value={newData.body} />
            </div>
          </div>

          {!contentObject?.parent_id && (
            <div className="grid gap-2">
              <Label htmlFor="source_url">Fonte</Label>
              <Input
                className="px-3"
                onChange={handleChange}
                onKeyDown={onKeyDown}
                name="source_url"
                id="source_url"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="https://origem.site/noticia"
                value={newData.source_url}
              />
              {errorObject?.key === 'source_url' && <p className="text-sm text-destructive">{errorObject.message}</p>}
            </div>
          )}

          {!contentObject?.parent_id && (
            <div className="grid gap-2">
              <Label htmlFor="variant">Título alternativo (teste A/B)</Label>
              <Input
                className="px-3"
                onChange={handleChange}
                onKeyDown={onKeyDown}
                name="variant"
                id="variant"
                autoCorrect="off"
                autoCapitalize="sentences"
                spellCheck={false}
                placeholder="Variação opcional do título para o teste A/B"
                value={newData.variant}
              />
              {errorObject?.key === 'variant' && <p className="text-sm text-destructive">{errorObject.message}</p>}
            </div>
          )}

          {!contentObject?.parent_id && (
            <div className="grid gap-2">
              <Label htmlFor="embed_url">Vídeo ou podcast (URL)</Label>
              <Input
                className="px-3"
                onChange={handleChange}
                onKeyDown={onKeyDown}
                name="embed_url"
                id="embed_url"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="https://www.youtube.com/watch?v=..."
                value={newData.embed_url}
              />
              {errorObject?.key === 'embed_url' && <p className="text-sm text-destructive">{errorObject.message}</p>}
            </div>
          )}

          {!contentObject?.id && !contentObject?.parent_id && (
            <div className="flex items-start gap-3">
              <Checkbox
                id="isSponsoredContent"
                name="isSponsoredContent"
                onCheckedChange={(checked) =>
                  handleChange({ target: { name: 'isSponsoredContent', checked: !!checked } })
                }
                checked={newData.isSponsoredContent}
              />
              <div className="grid gap-1">
                <Label htmlFor="isSponsoredContent">
                  Criar como publicação patrocinada. <Link href="/faq#publicacao-patrocinada">Saiba mais.</Link>
                </Label>
                <p className="text-xs text-muted-foreground">
                  Serão consumidos 100 TabCash para criar a publicação patrocinada.
                </p>
              </div>
            </div>
          )}

          {!contentObject?.parent_id && canEditEditorial && (
            <div className="flex flex-col gap-4 rounded-md border border-border p-4">
              <h2 className="m-0 text-base font-semibold">Campos editoriais</h2>

              <div className="grid gap-2">
                <Label htmlFor="kind">Gênero editorial</Label>
                <select
                  id="kind"
                  name="kind"
                  value={newData.kind}
                  onChange={handleChange}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">-</option>
                  <option value="news">Notícia</option>
                  <option value="analysis">Análise</option>
                  <option value="opinion">Opinião</option>
                  <option value="tutorial">Tutorial</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  Conteúdo do gênero &quot;Análise&quot; pode ficar exclusivo para assinantes.
                </p>
                {errorObject?.key === 'kind' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              </div>

              <EditorialSectionField newData={newData} handleChange={handleChange} errorObject={errorObject} />

              <div className="grid gap-2">
                <Label htmlFor="hero_image_url">Imagem de capa (URL externa)</Label>
                <Input
                  id="hero_image_url"
                  name="hero_image_url"
                  onChange={handleChange}
                  onKeyDown={onKeyDown}
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="https://exemplo.com/foto.jpg"
                  value={newData.hero_image_url}
                />
                <p className="text-xs text-muted-foreground">
                  Sem upload: a imagem é carregada de uma URL externa (http/https).
                </p>
                {errorObject?.key === 'hero_image_url' && (
                  <p className="text-sm text-destructive">{errorObject.message}</p>
                )}
              </div>

              {newData.hero_image_url && (
                <div className="grid gap-2">
                  <Label htmlFor="hero_image_alt">Texto alternativo da capa *</Label>
                  <Input
                    id="hero_image_alt"
                    name="hero_image_alt"
                    onChange={handleChange}
                    onKeyDown={onKeyDown}
                    value={newData.hero_image_alt}
                  />
                  <p className="text-xs text-muted-foreground">
                    Obrigatório quando há capa: descreve a imagem para leitores de tela.
                  </p>
                  {errorObject?.key === 'hero_image_alt' && (
                    <p className="text-sm text-destructive">{errorObject.message}</p>
                  )}
                </div>
              )}

              <div className="grid gap-2">
                <Label htmlFor="subtitle">Subtítulo</Label>
                <Input
                  id="subtitle"
                  name="subtitle"
                  onChange={handleChange}
                  onKeyDown={onKeyDown}
                  value={newData.subtitle}
                />
                {errorObject?.key === 'subtitle' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="summary">Resumo</Label>
                <Textarea id="summary" name="summary" onChange={handleChange} rows={3} value={newData.summary} />
                <p className="text-xs text-muted-foreground">Usado na home, cards e metadata da matéria.</p>
                {errorObject?.key === 'summary' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="caption">Legenda da capa</Label>
                <Input
                  id="caption"
                  name="caption"
                  onChange={handleChange}
                  onKeyDown={onKeyDown}
                  value={newData.caption}
                />
                {errorObject?.key === 'caption' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="credit">Crédito da capa</Label>
                <Input
                  id="credit"
                  name="credit"
                  onChange={handleChange}
                  onKeyDown={onKeyDown}
                  placeholder="Ex.: Foto: Nome do Fotógrafo/Agência"
                  value={newData.credit}
                />
                {errorObject?.key === 'credit' && <p className="text-sm text-destructive">{errorObject.message}</p>}
              </div>

              {canPublishContent && (
                <>
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="is_breaking"
                      name="is_breaking"
                      onCheckedChange={(checked) =>
                        handleChange({ target: { name: 'is_breaking', checked: !!checked } })
                      }
                      checked={newData.is_breaking}
                    />
                    <Label htmlFor="is_breaking">Marcar como plantão (breaking)</Label>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="editorial_priority">Prioridade editorial (0-10)</Label>
                    <Input
                      id="editorial_priority"
                      name="editorial_priority"
                      onChange={handleChange}
                      inputMode="numeric"
                      placeholder="0"
                      value={newData.editorial_priority}
                    />
                  </div>
                </>
              )}

              {!contentObject?.id && (
                <div className="flex items-center gap-3">
                  <Checkbox
                    id="isNewsType"
                    name="isNewsType"
                    onCheckedChange={(checked) => handleChange({ target: { name: 'isNewsType', checked: !!checked } })}
                    checked={newData.isNewsType}
                  />
                  <Label htmlFor="isNewsType">
                    Criar como notícia da redação (`type=news`): entra no fluxo de revisão.
                  </Label>
                </div>
              )}

              {newData.isNewsType && (
                <div className="grid gap-2">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="is_live"
                      name="is_live"
                      onCheckedChange={(checked) => handleChange({ target: { name: 'is_live', checked: !!checked } })}
                      checked={newData.is_live}
                    />
                    <Label htmlFor="is_live">Cobertura ao vivo: exibe o feed de atualizações na matéria.</Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A redação publica entradas curtas em tempo real; o feed aparece abaixo do texto.
                  </p>
                </div>
              )}

              <ContentTagsField
                content={contentObject}
                value={newData.tags}
                onChange={handleChange}
                errorObject={errorObject}
              />
            </div>
          )}

          {!contentObject?.parent_id && (
            <p className="text-sm text-muted-foreground">Os campos marcados com um asterisco (*) são obrigatórios.</p>
          )}

          {!contentObject?.parent_id && canEditEditorial && (
            <div className="flex flex-col gap-2">
              {showSchedule ? (
                <div className="flex flex-col gap-2">
                  <SchedulePicker
                    onSchedule={(isoSchedule) => setScheduledAt(isoSchedule)}
                    isLoading={isPosting}
                    disabled={isPosting}
                  />
                  {scheduledAt && (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-muted-foreground">
                        Publicação agendada para{' '}
                        {new Date(scheduledAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.
                      </p>
                      <Button type="button" disabled={isPosting} onClick={(event) => handleSubmit(event, 'scheduled')}>
                        Agendar publicação
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <Button type="button" variant="ghost" disabled={isPosting} onClick={() => setShowSchedule(true)}>
                    Agendar publicação.
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {contentObject && (
              <Button
                variant="ghost"
                type="button"
                disabled={isPosting}
                className="mr-1 text-sm font-normal text-muted-foreground"
                aria-label="Cancelar alteração"
                onClick={handleCancel}>
                Cancelar
              </Button>
            )}

            {canEditEditorial && (!contentObject?.id || contentObject?.status === 'draft') && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPosting}
                  onClick={(event) => handleSubmit(event, 'draft')}>
                  Salvar rascunho
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPosting}
                  onClick={(event) => handleSubmit(event, 'in_review')}>
                  Enviar para revisão
                </Button>
              </>
            )}

            <ButtonWithLoader
              variant="primary"
              type="submit"
              aria-label={isPosting ? 'Carregando...' : contentObject?.id ? 'Atualizar' : 'Publicar'}
              isLoading={isPosting}>
              {contentObject?.id ? 'Atualizar' : 'Publicar'}
            </ButtonWithLoader>
          </div>
        </div>
      </form>
    </div>
  );
}

// Seletor de editoria alimentado por `GET /api/v1/sections` (público).
function EditorialSectionField({ newData, handleChange, errorObject }) {
  const { data: sectionsData } = useSWR('/api/v1/sections', {
    revalidateOnFocus: false,
  });

  const sections = sectionsData?.body ?? [];

  return (
    <div className="grid gap-2">
      <Label htmlFor="section_id">Editoria</Label>
      <select
        id="section_id"
        name="section_id"
        value={newData.section_id}
        onChange={handleChange}
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
        <option value="">-</option>
        {sections.map((section) => (
          <option key={section.id} value={section.id}>
            {section.name}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">Vincula a matéria a uma editoria (home, navegação e métricas).</p>
      {errorObject?.key === 'section_id' && <p className="text-sm text-destructive">{errorObject.message}</p>}
    </div>
  );
}

function CompactMode({ contentObject, rootContent, setComponentMode }) {
  const [isLinkCopied, setCopied] = useState(false);
  const router = useRouter();
  const { user, isLoading } = useUser();
  const confirm = useConfirm();

  const isRootContent = rootContent.id === contentObject.parent_id;

  const handleClick = useCallback(async () => {
    if (user && !isLoading) {
      const confirmReply =
        contentObject?.owner_id === user.id
          ? await confirm({
              title: 'Você deseja responder ao seu próprio conteúdo?',
              content:
                'Ao responder à sua própria publicação, você não acumulará TabCoins. É recomendado editar o conteúdo existente caso precise complementar informações.',
              cancelButtonContent: 'Cancelar',
              confirmButtonContent: 'Responder',
              confirmButtonType: 'danger',
            })
          : true;

      if (!confirmReply) return;

      setComponentMode('edit');
    } else if (router) {
      router.push(`/login?redirect=${router.asPath}`);
    }
  }, [confirm, contentObject, isLoading, router, setComponentMode, user]);

  const handleShare = async () => {
    const title =
      isRootContent && rootContent.title
        ? rootContent.title
        : rootContent.title
          ? `Comentário de "${contentObject.owner_username}" em "${rootContent.title}"`
          : `Conteúdo de "${contentObject.owner_username}"`;
    const url = `${webserver.host}/${contentObject.owner_username}/${contentObject.slug}`;

    try {
      await navigator.share({ title, url });
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        alert('Não foi possível copiar o link. Verifique as permissões e se o navegador suporta a funcionalidade.');
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Tooltip text={`Responder para ${contentObject.owner_username}`} direction="n">
        <Button variant="outline" onClick={handleClick}>
          Responder
        </Button>
      </Tooltip>
      <Tooltip text={`Compartilhar ${isRootContent ? 'publicação' : 'comentário'}`} direction="n">
        <Button
          variant="outline"
          onClick={handleShare}
          aria-label={`Compartilhar ${isRootContent ? 'publicação' : 'comentário'}`}>
          {isLinkCopied ? <span className="text-muted-foreground">Link copiado!</span> : <ShareIcon size={16} />}
        </Button>
      </Tooltip>
    </div>
  );
}

function DeletedMode({ viewFrame }) {
  return (
    <div
      className={
        viewFrame
          ? 'flex w-full flex-col items-center gap-2 rounded-md border border-border p-4'
          : 'flex w-full flex-col items-center gap-2'
      }>
      <div className="text-center text-muted-foreground">Conteúdo excluído</div>
    </div>
  );
}

function ErrorMessage({ error, omitErrorId, ...props }) {
  const isErrorWithReadMore =
    error.error_location_code === 'MODEL:CONTENT:CREDIT_OR_DEBIT_TABCOINS:NEGATIVE_USER_EARNINGS';

  return (
    <Alert variant="destructive" {...props}>
      <AlertDescription>
        {createErrorMessage(error, { omitErrorId: omitErrorId || isErrorWithReadMore })}
        {isErrorWithReadMore && (
          <span className="mt-2 block">
            Para mais informações, leia:{' '}
            <Link href="/faq#erro-nova-publicacao">Não consigo criar novas publicações. O que fazer?</Link>
          </span>
        )}
      </AlertDescription>
    </Alert>
  );
}

function randomTitlePlaceholder() {
  return CONTENT_TITLE_PLACEHOLDER_EXAMPLES[Math.floor(Math.random() * CONTENT_TITLE_PLACEHOLDER_EXAMPLES.length)];
}

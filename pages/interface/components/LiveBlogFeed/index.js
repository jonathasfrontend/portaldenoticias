import { useState } from 'react';
import useSWR from 'swr';

import { ButtonWithLoader, PastTime, Viewer } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

export default function LiveBlogFeed({ content }) {
  const { user } = useUser();
  const [body, setBody] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const endpoint = `/api/v1/contents/${content.owner_username}/${content.slug}/live`;

  const {
    data: { body: livePosts },
    mutate,
    isLoading,
  } = useSWR(endpoint, {
    fallbackData: { body: [] },
    refreshInterval: 60_000,
    revalidateOnFocus: false,
  });

  const canPublishLivePost = user?.features?.includes('review:content');

  async function handleSubmit(event) {
    event.preventDefault();

    const trimmedBody = body.trim();

    if (!trimmedBody) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ body: trimmedBody }),
    });

    const responseBody = await response.json();

    setIsSubmitting(false);

    if (!response.ok) {
      setErrorMessage(responseBody?.message ?? 'Não foi possível publicar a entrada.');
      return;
    }

    setBody('');
    mutate();
  }

  return (
    <section aria-labelledby="live-blog-title" className="mt-4 w-full rounded-2xl border border-border p-5">
      <h2 id="live-blog-title" className="mb-1 text-lg font-semibold">
        Cobertura ao vivo
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Atualizações publicadas pela redação, da mais recente para a mais antiga.
      </p>

      {canPublishLivePost && (
        <form onSubmit={handleSubmit} className="mb-5 grid gap-2">
          <textarea
            name="live_post"
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Escreva uma atualização da cobertura"
            aria-label="Nova entrada da cobertura ao vivo"
            className="w-full resize-y rounded-md border border-input bg-background p-3 text-sm text-foreground"
          />
          {errorMessage && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          )}
          <ButtonWithLoader type="submit" isLoading={isSubmitting} variant="primary" className="justify-self-start">
            Publicar entrada
          </ButtonWithLoader>
        </form>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando atualizações…</p>
      ) : livePosts.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma atualização publicada ainda.</p>
      ) : (
        <ol aria-live="polite" className="m-0 grid list-none gap-4 border-l border-border pl-5">
          {livePosts.map((livePost) => (
            <li key={livePost.id}>
              <PastTime date={livePost.created_at} className="text-xs text-muted-foreground" />
              <div className="mt-1">
                <Viewer value={livePost.body} clobberPrefix={`live-${livePost.id}-`} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

import { useState } from 'react';
import useSWR from 'swr';

import { Box, ButtonWithLoader, Heading, PastTime, Text, Viewer } from '@/TabNewsUI';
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
    <Box
      as="section"
      aria-labelledby="live-blog-title"
      sx={{
        width: '100%',
        mt: 4,
        p: 4,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        borderRadius: '6px',
      }}>
      <Heading as="h2" id="live-blog-title" sx={{ fontSize: 2, mb: 1 }}>
        Cobertura ao vivo
      </Heading>
      <Text as="p" sx={{ color: 'fg.muted', mb: 3 }}>
        Atualizações publicadas pela redação, da mais recente para a mais antiga.
      </Text>

      {canPublishLivePost && (
        <Box as="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2, mb: 4 }}>
          <Box
            as="textarea"
            name="live_post"
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Escreva uma atualização da cobertura"
            aria-label="Nova entrada da cobertura ao vivo"
            sx={{
              width: '100%',
              resize: 'vertical',
              p: 2,
              borderRadius: '6px',
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'border.default',
              backgroundColor: 'canvas.default',
              color: 'fg.default',
            }}
          />
          {errorMessage && (
            <Text as="p" role="alert" sx={{ color: 'danger.fg' }}>
              {errorMessage}
            </Text>
          )}
          <ButtonWithLoader type="submit" isLoading={isSubmitting} variant="primary" sx={{ justifySelf: 'start' }}>
            Publicar entrada
          </ButtonWithLoader>
        </Box>
      )}

      {isLoading ? (
        <Text as="p" sx={{ color: 'fg.muted' }}>
          Carregando atualizações…
        </Text>
      ) : livePosts.length === 0 ? (
        <Text as="p" sx={{ color: 'fg.muted' }}>
          Nenhuma atualização publicada ainda.
        </Text>
      ) : (
        <Box as="ol" aria-live="polite" sx={{ display: 'grid', gap: 3, listStyle: 'none', m: 0, p: 0 }}>
          {livePosts.map((livePost) => (
            <Box
              as="li"
              key={livePost.id}
              sx={{
                pl: 3,
                borderLeftWidth: 2,
                borderLeftStyle: 'solid',
                borderColor: 'accent.muted',
              }}>
              <PastTime date={livePost.created_at} sx={{ fontSize: 0, color: 'fg.muted' }} />
              <Box sx={{ mt: 1 }}>
                <Viewer value={livePost.body} clobberPrefix={`live-${livePost.id}-`} />
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

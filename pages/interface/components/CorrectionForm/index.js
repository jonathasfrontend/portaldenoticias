import { useState } from 'react';

import { Box, ButtonWithLoader, Flash, FormControl, Text, Textarea } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

const TEXT_MAX_LENGTH = 2000;

// Mesmo gate imposto pela API (update:content sobre o conteúdo): o autor do
// conteúdo ou um editor com `update:content:others`.
export default function CorrectionForm({ content, onCreated }) {
  const { user } = useUser();
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const isOwner = user?.id === content?.owner_id;
  const isEditor = user?.features?.includes('update:content:others');

  if (!isOwner && !isEditor) {
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const trimmedText = text.trim();

    if (!trimmedText) return;

    setIsSubmitting(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/v1/contents/${content.owner_username}/${content.slug}/corrections`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: trimmedText }),
      });

      const responseBody = await response.json();

      if (!response.ok) {
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({ variant: 'success', text: 'Correção registrada. Ela aparece publicada na página.' });
      setText('');
      onCreated?.(responseBody);
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível registrar a correção. Verifique sua conexão.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Box
      as="section"
      aria-label="Registrar correção"
      sx={{
        width: '100%',
        mt: 3,
        p: 4,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        borderRadius: '6px',
      }}>
      <Text as="h2" sx={{ m: 0, mb: 2, fontSize: 2, fontWeight: 'semibold' }}>
        Registrar correção
      </Text>

      {message && (
        <Flash variant={message.variant} sx={{ mb: 3 }}>
          {message.text}
        </Flash>
      )}

      <Box as="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
        <FormControl id="correction-text">
          <FormControl.Label>Texto da correção</FormControl.Label>
          <Textarea
            name="correction_text"
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={TEXT_MAX_LENGTH}
            placeholder="Descreva o que foi corrigido e por quê."
            sx={{ width: '100%' }}
          />
        </FormControl>

        <Box>
          <ButtonWithLoader type="submit" isLoading={isSubmitting} variant="primary" disabled={!text.trim()}>
            Registrar correção
          </ButtonWithLoader>
        </Box>
      </Box>
    </Box>
  );
}

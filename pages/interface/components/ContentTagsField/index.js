import { useEffect, useState } from 'react';

import { FormControl, TextInput } from '@/TabNewsUI';

export function parseTagsInput(tagsString) {
  return (tagsString ?? '')
    .split(',')
    .map((tagName) => tagName.trim())
    .filter(Boolean);
}

// Campo de tags da matéria (P2.2): prefill via GET do conteúdo e payload
// simples de nomes separados por vírgula. O envio (PUT) acontece no submit
// do conteúdo, depois da resposta 200/201.
export default function ContentTagsField({ content, value, onChange, errorObject }) {
  const [prefilled, setPrefilled] = useState(false);

  const contentId = content?.id;
  const ownerUsername = content?.owner_username;
  const contentSlug = content?.slug;

  useEffect(() => {
    async function loadTags() {
      if (!contentId || !ownerUsername || !contentSlug || prefilled) return;

      try {
        const response = await fetch(`/api/v1/contents/${ownerUsername}/${contentSlug}/tags`);

        if (!response.ok) return;

        const tags = await response.json();

        if (Array.isArray(tags) && tags.length > 0 && !value) {
          onChange(tags.map((tag) => tag.name).join(', '));
        }
      } catch {
        // Prefill é best-effort: falha não bloqueia a edição.
      } finally {
        setPrefilled(true);
      }
    }

    loadTags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentId]);

  return (
    <FormControl id="content-tags">
      <FormControl.Label>Tags</FormControl.Label>
      <TextInput
        contrast
        name="tags"
        onChange={onChange}
        placeholder="Separadas por vírgula. Ex.: Economia, Juros"
        block={true}
        value={value}
      />
      <FormControl.Caption>Até 10 tags; novas são criadas automaticamente ao salvar.</FormControl.Caption>
      {errorObject?.key === 'tags' && (
        <FormControl.Validation variant="error">{errorObject.message}</FormControl.Validation>
      )}
    </FormControl>
  );
}

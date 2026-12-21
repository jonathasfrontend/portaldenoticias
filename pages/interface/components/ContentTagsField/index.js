import { useEffect, useRef } from 'react';

import { Input } from '@/ui/input';
import { Label } from '@/ui/label';

export function parseTagsInput(tagsString) {
  return (tagsString ?? '')
    .split(',')
    .map((tagName) => tagName.trim())
    .filter(Boolean);
}

// Campo de tags da matéria (P2.2): prefill via GET do conteúdo (única fonte —
// o EditMode não carrega) e payload simples de nomes separados por vírgula.
// O envio (PUT) acontece no submit do conteúdo, depois da resposta 200/201.
export default function ContentTagsField({ content, value, onChange, errorObject }) {
  const prefilledRef = useRef(false);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const contentId = content?.id;
  const ownerUsername = content?.owner_username;
  const contentSlug = content?.slug;

  useEffect(() => {
    async function loadTags() {
      if (!contentId || !ownerUsername || !contentSlug || prefilledRef.current) return;

      try {
        const response = await fetch(`/api/v1/contents/${ownerUsername}/${contentSlug}/tags`);

        if (!response.ok) return;

        const tags = await response.json();

        // Só preenche se o usuário não digitou nada enquanto o fetch voava
        // (latestValueRef guarda o valor mais recente do pai).
        if (Array.isArray(tags) && tags.length > 0 && !latestValueRef.current) {
          onChange(tags.map((tag) => tag.name).join(', '));
        }
      } catch {
        // Prefill é best-effort: falha não bloqueia a edição.
      } finally {
        prefilledRef.current = true;
      }
    }

    loadTags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentId]);

  const errorMessage = errorObject?.key === 'tags' ? errorObject.message : null;

  return (
    <div className="space-y-2">
      <Label htmlFor="content-tags">Tags</Label>
      <Input
        id="content-tags"
        name="tags"
        onChange={onChange}
        placeholder="Separadas por vírgula. Ex.: Economia, Juros"
        value={value}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? 'content-tags-error' : 'content-tags-caption'}
      />
      <p id="content-tags-caption" className="text-sm text-muted-foreground">
        Até 10 tags; novas são criadas automaticamente ao salvar.
      </p>
      {errorMessage ? (
        <p id="content-tags-error" className="text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

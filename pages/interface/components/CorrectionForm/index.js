import { useState } from 'react';

import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Label } from '@/ui/label';
import { Textarea } from '@/ui/textarea';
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
    <section aria-label="Registrar correção" className="mt-3 w-full rounded-2xl border border-border p-5">
      <h2 className="m-0 mb-2 text-lg font-semibold">Registrar correção</h2>

      {message && (
        <Alert variant={message.variant === 'danger' ? 'destructive' : 'default'} className="mb-3">
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid gap-3">
        <div className="grid gap-2">
          <Label htmlFor="correction-text">Texto da correção</Label>
          <Textarea
            id="correction-text"
            name="correction_text"
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={TEXT_MAX_LENGTH}
            placeholder="Descreva o que foi corrigido e por quê."
            className="w-full"
          />
        </div>

        <div>
          <Button type="submit" disabled={isSubmitting || !text.trim()}>
            {isSubmitting ? 'Registrando...' : 'Registrar correção'}
          </Button>
        </div>
      </form>
    </section>
  );
}

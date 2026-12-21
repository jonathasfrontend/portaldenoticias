import { useRouter } from 'next/router';
import { useState } from 'react';
import useSWR from 'swr';

import { DefaultLayout, Link, useConfirm } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Card, CardContent } from '@/ui/card';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select';
import { createErrorMessage, useUser } from 'pages/interface';

const EDITORIAL_SLOT_KEYS = [
  { value: 'hero', label: 'Manchete principal (hero)' },
  ...[1, 2, 3, 4, 5].map((number) => ({
    value: `highlight_${number}`,
    label: `Destaque ${number}`,
  })),
];

export default function PainelCapaPage() {
  const router = useRouter();
  const { user, isLoading } = useUser();

  if (!isLoading && !user) {
    router.push('/login?redirect=/painel/capa');
  }

  const canManage = user?.features?.includes('publish:content');

  return (
    <DefaultLayout metadata={{ title: 'Capa da home' }}>
      {!isLoading && !canManage && user && (
        <Alert variant="destructive">
          <AlertDescription>
            Somente quem possui o papel de publicação (`publish:content`) edita a capa.
          </AlertDescription>
        </Alert>
      )}
      {canManage && <CapaEditor />}
    </DefaultLayout>
  );
}

function CapaEditor() {
  const confirm = useConfirm();
  const [slotKey, setSlotKey] = useState('hero');
  const [contentUrl, setContentUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const {
    data: slotsData,
    error: slotsError,
    isLoading: slotsLoading,
    mutate,
  } = useSWR('/api/v1/home-slots', {
    revalidateOnFocus: false,
  });

  const slots = (slotsData?.body ?? []).filter((slot) => slot.slot_key !== undefined);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);

    try {
      const parsed = parseContentUrl(contentUrl);

      if (!parsed) {
        setMessage({
          variant: 'danger',
          text: 'Informe a URL da matéria, ex.: https://www.tabnews.com.br/autor/slug.',
        });
        return;
      }

      const contentResponse = await fetch(`/api/v1/contents/${parsed.ownerUsername}/${parsed.slug}`);
      const contentResponseBody = await contentResponse.json();

      if (!contentResponse.ok) {
        setMessage({
          variant: 'danger',
          text: createErrorMessage(contentResponseBody),
        });
        return;
      }

      const slotResponse = await fetch('/api/v1/home-slots', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slot_key: slotKey,
          content_id: contentResponseBody.id,
          ...(expiresAt ? { expires_at: new Date(`${expiresAt}T12:00:00`).toISOString() } : {}),
        }),
      });

      const slotResponseBody = await slotResponse.json();

      if (!slotResponse.ok) {
        setMessage({
          variant: 'danger',
          text: createErrorMessage(slotResponseBody),
        });
        return;
      }

      setMessage({ variant: 'success', text: `Slot "${slotKey}" definido para "${contentResponseBody.title}".` });
      setContentUrl('');
      setExpiresAt('');
      await mutate();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível conectar ao TabNews. Tente novamente.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemove(slotToRemove) {
    const confirmed = await confirm({
      title: `Remover o slot "${slotToRemove}"?`,
      content: 'A home volta a usar o ranking orgânico nesse espaço.',
      cancelButtonContent: 'Cancelar',
      confirmButtonContent: 'Remover',
      confirmButtonType: 'danger',
    });

    if (!confirmed) return;

    setMessage(null);

    try {
      const response = await fetch(`/api/v1/home-slots?slot_key=${encodeURIComponent(slotToRemove)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const responseBody = await response.json();
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({ variant: 'success', text: `Slot "${slotToRemove}" removido.` });
      await mutate();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível conectar ao TabNews. Tente novamente.' });
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Capa da home</h1>
        <p className="text-sm text-muted-foreground">
          Fixa a manchete principal e os destaques da home. O ranking por TabCoins continua no resto da página.
        </p>
      </div>

      {message && (
        <Alert variant={message.variant === 'danger' ? 'destructive' : 'default'}>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      {slotsError && (
        <Alert variant="destructive">
          <AlertDescription>Não foi possível carregar os slots: {createErrorMessage(slotsError)}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleSubmit} className="grid max-w-[560px] gap-4">
            <div className="space-y-2">
              <Label htmlFor="slot_key">Slot</Label>
              <Select value={slotKey} onValueChange={setSlotKey}>
                <SelectTrigger id="slot_key" aria-label="Slot">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EDITORIAL_SLOT_KEYS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="content_url">URL da matéria</Label>
              <Input
                id="content_url"
                value={contentUrl}
                onChange={(event) => setContentUrl(event.target.value)}
                placeholder="https://www.tabnews.com.br/autor/slug-da-materia"
              />
              <p className="text-xs text-muted-foreground">A matéria precisa estar publicada.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="expires_at">Expira em (opcional)</Label>
              <Input
                id="expires_at"
                type="date"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
              />
            </div>

            <div>
              <Button type="submit" disabled={isSubmitting || !contentUrl}>
                {isSubmitting ? 'Salvando...' : 'Definir slot'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Slots ativos</h2>

        {slotsLoading ? (
          <p className="text-sm text-muted-foreground">Carregando slots...</p>
        ) : slots.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum slot definido — a home usa só o ranking orgânico.</p>
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0">
            {slots.map((slot) => (
              <li key={slot.slot_key}>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-semibold">{slot.slot_key}</p>
                      <Link href={`/${slot.content.owner_username}/${slot.content.slug}`}>
                        {slot.content.title ?? slot.content.slug}
                      </Link>
                      {slot.expires_at && (
                        <p className="text-xs text-muted-foreground">
                          Expira em {new Date(slot.expires_at).toLocaleDateString('pt-BR')}
                        </p>
                      )}
                    </div>

                    {!slot.slot_key.startsWith('ad_') && (
                      <Button variant="destructive" size="sm" type="button" onClick={() => handleRemove(slot.slot_key)}>
                        Remover
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function parseContentUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  const withoutOrigin = value.trim().replace(/^https?:\/\/[^/]+/i, '');
  const match = withoutOrigin.match(/^\/([^/]+)\/([^/?#]+)/);

  if (!match) {
    return null;
  }

  return { ownerUsername: decodeURIComponent(match[1]), slug: decodeURIComponent(match[2]) };
}

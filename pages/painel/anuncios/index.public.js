import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Card, CardContent } from '@/ui/card';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select';
import { createErrorMessage, useUser } from 'pages/interface';

const AD_SLOT_KEYS = ['ad_home_top', 'ad_home_middle', 'ad_article', 'ad_feed'];

const AD_FEATURES = ['publish:content'];

export default function AnunciosPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser();

  const canManage = user?.features?.some((feature) => AD_FEATURES.includes(feature));

  const { data: slotsData, mutate: mutateSlots } = useSWR(canManage ? '/api/v1/home-slots' : null);
  const { data: adsData } = useSWR(canManage ? '/api/v1/sponsored-beta?per_page=50' : null);

  const adSlots = (slotsData?.body ?? []).filter((slot) => slot.slot_key.startsWith('ad_'));
  const ads = adsData?.body ?? [];

  const [slotKey, setSlotKey] = useState(AD_SLOT_KEYS[0]);
  const [contentId, setContentId] = useState('');
  const [position, setPosition] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login?redirect=/painel/anuncios');
    }
  }, [isUserLoading, user, router]);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/home-slots', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slot_key: slotKey,
          content_id: contentId || undefined,
          position: Number(position) || 0,
          expires_at: expiresAt || null,
        }),
      });

      const responseBody = await response.json();

      if (!response.ok) {
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({ variant: 'success', text: `Slot "${slotKey}" atualizado.` });
      mutateSlots();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível salvar o slot de anúncio.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemove(slotToRemove) {
    setMessage(null);

    const response = await fetch(`/api/v1/home-slots?slot_key=${encodeURIComponent(slotToRemove)}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const responseBody = await response.json().catch(() => ({}));
      setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
      return;
    }

    setMessage({ variant: 'success', text: `Slot "${slotToRemove}" desativado.` });
    mutateSlots();
  }

  if (isUserLoading) {
    return (
      <DefaultLayout metadata={{ title: 'Anúncios' }}>
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </DefaultLayout>
    );
  }

  if (!user || !canManage) {
    return (
      <DefaultLayout metadata={{ title: 'Anúncios' }}>
        <Alert variant="destructive">
          <AlertDescription>Você não possui permissão para gerenciar anúncios.</AlertDescription>
        </Alert>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Anúncios' }}>
      <div className="w-full space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Anúncios</h1>
          <p className="text-sm text-muted-foreground">
            Slots de publicidade são identificados pelo prefixo <code>ad_</code> e sempre exibidos com o rótulo
            &quot;Publicidade&quot;. Anúncios são conteúdos do tipo <code>ad</code> e nunca entram no ranking orgânico.
          </p>
        </div>

        {message && (
          <Alert variant={message.variant === 'danger' ? 'destructive' : 'default'}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSubmit} className="grid gap-4">
              <h2 className="font-display text-xl font-semibold tracking-tight">Criar ou atualizar slot</h2>

              <div className="space-y-2">
                <Label htmlFor="slot_key">Slot</Label>
                <Select value={slotKey} onValueChange={setSlotKey}>
                  <SelectTrigger id="slot_key" aria-label="Slot">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AD_SLOT_KEYS.map((key) => (
                      <SelectItem key={key} value={key}>
                        {key}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="content_id">Publicação patrocinada</Label>
                <Select value={contentId} onValueChange={setContentId}>
                  <SelectTrigger id="content_id" aria-label="Publicação patrocinada">
                    <SelectValue placeholder="Selecione um anúncio publicado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Selecione um anúncio publicado</SelectItem>
                    {ads.map((ad) => (
                      <SelectItem key={ad.id} value={ad.id}>
                        {ad.title} ({ad.owner_username})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {ads.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Nenhum anúncio publicado. <Link href="/publicar">Crie uma publicação patrocinada</Link> primeiro.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="position">Posição</Label>
                <Input
                  id="position"
                  value={position}
                  onChange={(event) => setPosition(event.target.value)}
                  inputMode="numeric"
                  placeholder="0"
                />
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
                <Button type="submit" disabled={isSubmitting || !contentId || contentId === 'none'}>
                  {isSubmitting ? 'Salvando...' : 'Salvar slot'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Slots ativos</h2>

          {adSlots.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum slot de anúncio ativo no momento.</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {adSlots.map((slot) => (
                <li key={slot.slot_key}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-semibold">{slot.slot_key}</p>
                        <p className="text-sm text-muted-foreground">
                          {slot.content?.title} • {slot.content?.owner_username}
                          {slot.expires_at
                            ? ` • expira em ${new Date(slot.expires_at).toLocaleDateString('pt-BR')}`
                            : ''}
                        </p>
                      </div>
                      <Button variant="destructive" size="sm" onClick={() => handleRemove(slot.slot_key)}>
                        Desativar
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DefaultLayout>
  );
}

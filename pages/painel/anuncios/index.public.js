import { Select } from '@tabnews/ui';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, DefaultLayout, Flash, FormControl, Heading, Link, Text, TextInput } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

const AD_SLOT_KEYS = ['ad_home_top', 'ad_home_middle', 'ad_article', 'ad_feed'];

const EDITORIAL_FEATURES = ['create:content:news', 'review:content', 'publish:content'];

export default function AnunciosPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser();

  const canManage = user?.features?.some((feature) => EDITORIAL_FEATURES.includes(feature));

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
        <Heading>Carregando...</Heading>
      </DefaultLayout>
    );
  }

  if (!user || !canManage) {
    return (
      <DefaultLayout metadata={{ title: 'Anúncios' }}>
        <Flash variant="danger">Você não possui permissão para gerenciar anúncios.</Flash>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Anúncios' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1" sx={{ mb: 2 }}>
          Anúncios
        </Heading>
        <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
          Slots de publicidade são identificados pelo prefixo <code>ad_</code> e sempre exibidos com o rótulo
          &quot;Publicidade&quot;. Anúncios são conteúdos do tipo <code>ad</code> e nunca entram no ranking orgânico.
        </Text>

        {message && (
          <Flash variant={message.variant} sx={{ mb: 3 }}>
            {message.text}
          </Flash>
        )}

        <Box
          as="form"
          onSubmit={handleSubmit}
          sx={{
            display: 'grid',
            gap: 3,
            p: 4,
            mb: 4,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: 'border.default',
            borderRadius: '6px',
          }}>
          <Heading as="h2" sx={{ fontSize: 2 }}>
            Criar ou atualizar slot
          </Heading>

          <FormControl id="slot_key">
            <FormControl.Label>Slot</FormControl.Label>
            <Select value={slotKey} onChange={(event) => setSlotKey(event.target.value)}>
              {AD_SLOT_KEYS.map((key) => (
                <Select.Option key={key} value={key}>
                  {key}
                </Select.Option>
              ))}
            </Select>
          </FormControl>

          <FormControl id="content_id">
            <FormControl.Label>Publicação patrocinada</FormControl.Label>
            <Select value={contentId} onChange={(event) => setContentId(event.target.value)}>
              <Select.Option value="">Selecione um anúncio publicado</Select.Option>
              {ads.map((ad) => (
                <Select.Option key={ad.id} value={ad.id}>
                  {ad.title} ({ad.owner_username})
                </Select.Option>
              ))}
            </Select>
            {ads.length === 0 && (
              <FormControl.Caption>
                Nenhum anúncio publicado. <Link href="/publicar">Crie uma publicação patrocinada</Link> primeiro.
              </FormControl.Caption>
            )}
          </FormControl>

          <FormControl id="position">
            <FormControl.Label>Posição</FormControl.Label>
            <TextInput
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              inputMode="numeric"
              placeholder="0"
            />
          </FormControl>

          <FormControl id="expires_at">
            <FormControl.Label>Expira em (opcional)</FormControl.Label>
            <TextInput
              type="date"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
            />
          </FormControl>

          <Box>
            <Button type="submit" variant="primary" disabled={isSubmitting || !contentId}>
              {isSubmitting ? 'Salvando...' : 'Salvar slot'}
            </Button>
          </Box>
        </Box>

        <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
          Slots ativos
        </Heading>

        {adSlots.length === 0 ? (
          <Text>Nenhum slot de anúncio ativo no momento.</Text>
        ) : (
          <Box as="ul" sx={{ display: 'grid', gap: 2, padding: 0, margin: 0, listStyle: 'none' }}>
            {adSlots.map((slot) => (
              <Box
                as="li"
                key={slot.slot_key}
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 2,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  p: 3,
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: 'border.default',
                  borderRadius: '6px',
                }}>
                <Box>
                  <Text sx={{ fontWeight: 'semibold' }}>{slot.slot_key}</Text>
                  <Text as="p" sx={{ fontSize: 0, color: 'fg.muted' }}>
                    {slot.content?.title} · {slot.content?.owner_username}
                    {slot.expires_at ? ` · expira em ${new Date(slot.expires_at).toLocaleDateString('pt-BR')}` : ''}
                  </Text>
                </Box>
                <Button variant="danger" size="small" onClick={() => handleRemove(slot.slot_key)}>
                  Desativar
                </Button>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </DefaultLayout>
  );
}

import { useRouter } from 'next/router';
import { useState } from 'react';
import useSWR from 'swr';

import {
  Box,
  ButtonWithLoader,
  DefaultLayout,
  Flash,
  FormControl,
  Heading,
  Link,
  Select,
  Text,
  TextInput,
  useConfirm,
} from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

// P1.2 — Home builder: o editor fixa a manchete (hero) e os destaques
// usando a API que já existe (PUT/DELETE /api/v1/home-slots, gate
// `publish:content`). A home lê os slots e renderiza o HeroCard clicável.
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
        <Flash variant="danger">Somente quem possui o papel de publicação (`publish:content`) edita a capa.</Flash>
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
    <Box sx={{ width: '100%' }}>
      <Heading as="h1" sx={{ mb: 2 }}>
        Capa da home
      </Heading>

      <Text as="p" sx={{ mb: 4, color: 'fg.muted' }}>
        Fixa a manchete principal e os destaques da home. O ranking por TabCoins continua no resto da página.
      </Text>

      {message && (
        <Flash variant={message.variant} sx={{ mb: 3 }}>
          {message.text}
        </Flash>
      )}

      {slotsError && (
        <Flash variant="danger" sx={{ mb: 3 }}>
          Não foi possível carregar os slots: {createErrorMessage(slotsError)}
        </Flash>
      )}

      <Box
        as="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', gap: 3, mb: 4, maxWidth: '560px' }}>
        <FormControl id="slot_key">
          <FormControl.Label>Slot</FormControl.Label>
          <Select value={slotKey} onChange={(event) => setSlotKey(event.target.value)} block>
            {EDITORIAL_SLOT_KEYS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormControl>

        <FormControl id="content_url">
          <FormControl.Label>URL da matéria</FormControl.Label>
          <TextInput
            contrast
            value={contentUrl}
            onChange={(event) => setContentUrl(event.target.value)}
            placeholder="https://www.tabnews.com.br/autor/slug-da-materia"
            block
          />
          <FormControl.Caption>A matéria precisa estar publicada.</FormControl.Caption>
        </FormControl>

        <FormControl id="expires_at">
          <FormControl.Label>Expira em (opcional)</FormControl.Label>
          <TextInput type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
        </FormControl>

        <Box>
          <ButtonWithLoader
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting || !contentUrl}>
            {isSubmitting ? 'Salvando...' : 'Definir slot'}
          </ButtonWithLoader>
        </Box>
      </Box>

      <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
        Slots ativos
      </Heading>

      {slotsLoading ? (
        <Text>Carregando slots...</Text>
      ) : slots.length === 0 ? (
        <Text sx={{ color: 'fg.muted' }}>Nenhum slot definido — a home usa só o ranking orgânico.</Text>
      ) : (
        <Box as="ul" sx={{ display: 'grid', gap: 2, padding: 0, margin: 0, listStyle: 'none' }}>
          {slots.map((slot) => (
            <Box
              as="li"
              key={slot.slot_key}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 3,
                p: 3,
                borderWidth: 1,
                borderStyle: 'solid',
                borderColor: 'border.default',
                borderRadius: '6px',
                flexWrap: 'wrap',
              }}>
              <Box>
                <Text sx={{ fontWeight: 'semibold', display: 'block' }}>{slot.slot_key}</Text>
                <Link href={`/${slot.content.owner_username}/${slot.content.slug}`}>
                  {slot.content.title ?? slot.content.slug}
                </Link>
                {slot.expires_at && (
                  <Text as="p" sx={{ fontSize: 0, color: 'fg.muted', m: 0 }}>
                    Expira em {new Date(slot.expires_at).toLocaleDateString('pt-BR')}
                  </Text>
                )}
              </Box>

              {!slot.slot_key.startsWith('ad_') && (
                <ButtonWithLoader
                  variant="danger"
                  size="small"
                  type="button"
                  onClick={() => handleRemove(slot.slot_key)}>
                  Remover
                </ButtonWithLoader>
              )}
            </Box>
          ))}
        </Box>
      )}
    </Box>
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

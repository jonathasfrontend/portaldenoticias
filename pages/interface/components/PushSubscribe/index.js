import { useEffect, useState } from 'react';

import { Box, ButtonWithLoader, Text } from '@/TabNewsUI';

// Estados: null (desconhecido) | 'checking' | 'supported' | 'unconfigured'
// | 'denied' | 'subscribed' | 'error'. O botão vive no Header, então o
// bloco renderizado é compacto (BUG-009) e todo estado relevante tem
// feedback visível (BUG-010) — inclusive inscrições já existentes,
// detectadas ao montar (BUG-011).
export default function PushSubscribe({ user }) {
  const [status, setStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(base64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      output[i] = raw.charCodeAt(i);
    }
    return output;
  }

  useEffect(() => {
    async function detectCurrentStatus() {
      if (!user) return;

      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        setStatus('unsupported');
        return;
      }

      if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
        setStatus('unconfigured');
        return;
      }

      setStatus('checking');

      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const existingSubscription = await registration?.pushManager.getSubscription();

        if (existingSubscription) {
          setStatus('subscribed');
          return;
        }

        if (Notification.permission === 'denied') {
          setStatus('denied');
          return;
        }

        setStatus(null);
      } catch {
        setStatus(null);
      }
    }

    detectCurrentStatus();
  }, [user]);

  async function subscribe() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported');
      return;
    }

    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) {
      setStatus('unconfigured');
      return;
    }

    setIsLoading(true);

    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        setStatus('subscribed');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatus('denied');
        return;
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const response = await fetch('/api/v1/push/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          p256dh: subscription.keys?.p256dh,
          push_auth: subscription.keys?.auth,
        }),
      });

      if (response.ok) {
        setStatus('subscribed');
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    } finally {
      setIsLoading(false);
    }
  }

  async function unsubscribe() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    setIsLoading(true);

    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        await fetch('/api/v1/push/subscriptions', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }

      setStatus(null);
    } catch {
      setStatus('error');
    } finally {
      setIsLoading(false);
    }
  }

  if (!user) return null;

  // Sem suporte do navegador não há ação possível: o botão some.
  if (status === 'unsupported') return null;

  const STATUS_LABELS = {
    unconfigured: 'Notificações indisponíveis (serviço não configurado neste ambiente)',
    denied: 'Notificações bloqueadas nas permissões do navegador',
    error: 'Não foi possível atualizar as notificações. Tente novamente.',
  };

  const statusMessage = STATUS_LABELS[status];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <ButtonWithLoader
        type="button"
        size="small"
        variant={status === 'subscribed' ? 'danger' : 'default'}
        isLoading={status === 'checking' || isLoading}
        disabled={status === 'unconfigured' || status === 'denied' || status === 'checking' || isLoading}
        title={statusMessage ?? undefined}
        onClick={status === 'subscribed' ? unsubscribe : subscribe}>
        {status === 'subscribed' ? 'Cancelar notificações' : 'Ativar notificações'}
      </ButtonWithLoader>

      {statusMessage && (
        <Text sx={{ fontSize: 0, color: 'fg.muted', textAlign: 'right', maxWidth: '260px' }}>{statusMessage}</Text>
      )}
    </Box>
  );
}

import { useState } from 'react';

import { Box, ButtonWithLoader, Text } from '@/TabNewsUI';

export default function PushSubscribe({ user }) {
  const [status, setStatus] = useState(null); // null | 'supported' | 'subscribed' | 'unsupported' | 'denied'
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

  async function subscribe() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported');
      return;
    }

    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) {
      setStatus('unsupported');
      return;
    }

    setIsLoading(true);

    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

      const existingSubscription = await registration.pushManager.getSubscription();
      if (existingSubscription) {
        setStatus('subscribed');
        setIsLoading(false);
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatus('denied');
        setIsLoading(false);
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
        setStatus(null);
      }
    } catch {
      setStatus(null);
    } finally {
      setIsLoading(false);
    }
  }

  async function unsubscribe() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    setIsLoading(true);

    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration.pushManager.getSubscription();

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
      // ignora falha de rede
    } finally {
      setIsLoading(false);
    }
  }

  if (!user) return null;
  if (status === 'unsupported') return null;

  return (
    <Box
      as="section"
      sx={{
        mt: 4,
        p: 4,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        borderRadius: '6px',
        width: '100%',
      }}>
      <Text as="p" sx={{ mb: 3, color: 'fg.muted', fontSize: 0 }}>
        Receba notificações de novas notícias e plantões no seu navegador.
      </Text>

      {status === 'subscribed' ? (
        <ButtonWithLoader
          type="button"
          variant="danger"
          isLoading={isLoading}
          disabled={isLoading}
          onClick={unsubscribe}>
          Cancelar notificações
        </ButtonWithLoader>
      ) : (
        <ButtonWithLoader
          type="button"
          variant="primary"
          isLoading={isLoading}
          disabled={isLoading}
          onClick={subscribe}>
          Ativar notificações
        </ButtonWithLoader>
      )}
    </Box>
  );
}

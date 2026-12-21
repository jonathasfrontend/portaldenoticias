import { useEffect, useState } from 'react';

import { DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';

export default function ConfirmNewsletter() {
  const [status, setStatus] = useState(null); // 'loading' | 'ok' | 'error'
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    if (!token) {
      setStatus('error');
      setMessage('Token de confirmação não informado.');
      return;
    }

    setStatus('loading');

    fetch('/api/v1/subscriptions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) {
          setStatus('ok');
          setMessage(`Inscrição confirmada para ${body.email}. Você já recebe o resumo diário.`);
        } else {
          setStatus('error');
          setMessage(body.message || 'Não foi possível confirmar a inscrição.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Erro ao confirmar a inscrição. Tente novamente.');
      });
  }, []);

  return (
    <DefaultLayout metadata={{ title: 'Confirmar inscrição na newsletter' }}>
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-4 font-display text-2xl font-semibold tracking-tight">Confirmar inscrição</h1>

        {status === 'loading' && (
          <Alert>
            <AlertDescription>Confirmando sua inscrição…</AlertDescription>
          </Alert>
        )}

        {status === 'ok' && (
          <Alert>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {status === 'error' && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {status === null && <p className="text-sm text-muted-foreground">Nenhuma ação de confirmação foi iniciada.</p>}
      </div>
    </DefaultLayout>
  );
}

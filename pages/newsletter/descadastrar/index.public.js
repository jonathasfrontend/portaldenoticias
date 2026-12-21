import { useEffect, useState } from 'react';

import { DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';

export default function UnsubscribeNewsletter() {
  const [status, setStatus] = useState(null); // 'loading' | 'ok' | 'error'
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    if (!token) {
      setStatus('error');
      setMessage('Token de descadastro não informado.');
      return;
    }

    setStatus('loading');

    fetch(`/api/v1/subscriptions?token=${encodeURIComponent(token)}`, {
      method: 'DELETE',
    })
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) {
          setStatus('ok');
          setMessage(`Você foi descadastrado com sucesso.`);
        } else {
          setStatus('error');
          setMessage(body.message || 'Não foi possível descadastrar.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Erro ao descadastrar. Tente novamente.');
      });
  }, []);

  return (
    <DefaultLayout metadata={{ title: 'Descadastrar newsletter' }}>
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-4 font-display text-2xl font-semibold tracking-tight">Descadastro da newsletter</h1>

        {status === 'loading' && (
          <Alert>
            <AlertDescription>Processando seu descadastro…</AlertDescription>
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

        {status === null && <p className="text-sm text-muted-foreground">Nenhuma ação de descadastro foi iniciada.</p>}
      </div>
    </DefaultLayout>
  );
}

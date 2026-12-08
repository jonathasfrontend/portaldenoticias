import { useEffect, useState } from 'react';

import { DefaultLayout, Flash, Heading, Text } from '@/TabNewsUI';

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
      <Heading as="h1" sx={{ mb: 3 }}>
        Confirmar inscrição
      </Heading>

      {status === 'loading' && <Flash variant="info">Confirmando sua inscrição…</Flash>}

      {status === 'ok' && <Flash variant="success">{message}</Flash>}

      {status === 'error' && <Flash variant="danger">{message}</Flash>}

      {status === null && <Text>Nenhuma ação de confirmação foi iniciada.</Text>}
    </DefaultLayout>
  );
}

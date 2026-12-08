import { useEffect, useState } from 'react';

import { DefaultLayout, Flash, Heading, Text } from '@/TabNewsUI';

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
      <Heading as="h1" sx={{ mb: 3 }}>
        Descadastro da newsletter
      </Heading>

      {status === 'loading' && <Flash variant="info">Processando seu descadastro…</Flash>}

      {status === 'ok' && <Flash variant="success">{message}</Flash>}

      {status === 'error' && <Flash variant="danger">{message}</Flash>}

      {status === null && <Text>Nenhuma ação de descadastro foi iniciada.</Text>}
    </DefaultLayout>
  );
}

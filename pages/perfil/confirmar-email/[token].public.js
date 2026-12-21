import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { createErrorMessage, useUser } from 'pages/interface';

// Efeito puramente pós-hidratação: mantém react-confetti fora do chunk compartilhado.
const Confetti = dynamic(() => import('@/Confetti'), { ssr: false });

export default function ConfirmEmail() {
  const router = useRouter();
  const { token } = router.query;
  const { fetchUser } = useUser();
  const [globalMessage, setGlobalMessage] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleEmailConfirmation = async (token, updateUserCache) => {
    try {
      setIsLoading(true);

      const response = await fetch(`/api/v1/email-confirmation`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token_id: token,
        }),
      });

      if (response.status === 200) {
        setIsSuccess(true);
        setGlobalMessage('Seu email foi alterado com sucesso!');
        updateUserCache();
        return;
      }

      if (response.status >= 400 && response.status <= 503) {
        const responseBody = await response.json();
        setGlobalMessage(
          createErrorMessage(responseBody, {
            omitErrorId: [400, 404].includes(response.status),
          }),
        );
        setIsSuccess(false);
        return;
      }

      setIsSuccess(false);
      throw new Error(response.statusText);
    } catch (error) {
      setGlobalMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      handleEmailConfirmation(token, fetchUser);
    }
  }, [fetchUser, token]);

  return (
    <>
      {isSuccess && <Confetti />}
      <DefaultLayout containerWidth="medium" metadata={{ title: 'Confirmar alteração de email' }}>
        <div className="mt-10 flex w-full flex-col items-center">
          {isLoading ? (
            <Alert>
              <AlertDescription>Verificando Token de Alteração de Email...</AlertDescription>
            </Alert>
          ) : (
            <Alert variant={isSuccess ? 'default' : 'destructive'}>
              <AlertDescription>{globalMessage}</AlertDescription>
            </Alert>
          )}
        </div>
      </DefaultLayout>
    </>
  );
}

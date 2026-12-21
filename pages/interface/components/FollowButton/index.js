import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { useUser } from 'pages/interface';

const TARGET_LABELS = {
  section: 'editoria',
  user: 'autor',
};

const LOAD_ERROR_MESSAGE = 'Não foi possível verificar se você segue este conteúdo.';

export default function FollowButton({ targetType, targetId, targetName, ...props }) {
  const { user, isLoading: isUserLoading } = useUser();
  const router = useRouter();
  const [isFollowing, setIsFollowing] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [statusAttempt, setStatusAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;

    if (!user) {
      setIsFollowing(false);
      return;
    }

    setIsFollowing(null);

    fetch('/api/v1/follows')
      .then((response) => {
        if (!response.ok) {
          throw new Error(LOAD_ERROR_MESSAGE);
        }

        return response.json();
      })
      .then((follows) => {
        if (isCancelled) return;

        setIsFollowing(follows.some((follow) => follow.target_type === targetType && follow.target_id === targetId));
      })
      .catch(() => {
        if (isCancelled) return;

        // Estado desconhecido: nunca renderiza "Seguir" como se fosse resposta.
        setLoadError(LOAD_ERROR_MESSAGE);
      });

    return () => {
      isCancelled = true;
    };
  }, [user, targetType, targetId, statusAttempt]);

  async function handleClick() {
    setError(null);

    if (!user) {
      router.push(`/login?redirect=${router.asPath}`);
      return;
    }

    setIsLoading(true);

    try {
      if (isFollowing) {
        const query = new URLSearchParams({ target_type: targetType, target_id: targetId });
        const response = await fetch(`/api/v1/follows?${query}`, { method: 'DELETE' });

        if (!response.ok) throw new Error('Não foi possível deixar de seguir.');

        setIsFollowing(false);
      } else {
        const response = await fetch('/api/v1/follows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target_type: targetType, target_id: targetId }),
        });

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.message ?? 'Não foi possível seguir.');
        }

        setIsFollowing(true);
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsLoading(false);
    }
  }

  const targetLabel = TARGET_LABELS[targetType] ?? 'conteúdo';
  const isBusy = isUserLoading || isLoading || isFollowing === null;

  return (
    <>
      <Button
        variant={isFollowing ? 'secondary' : 'default'}
        size="sm"
        disabled={isBusy}
        onClick={handleClick}
        aria-pressed={Boolean(isFollowing)}
        className="rounded-full"
        {...props}>
        {isLoading
          ? '...'
          : isFollowing
            ? `Seguindo ${targetName ?? targetLabel}`
            : `Seguir ${targetName ?? targetLabel}`}
      </Button>
      {loadError && (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>
            {loadError}{' '}
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => {
                setLoadError(null);
                setStatusAttempt((attempt) => attempt + 1);
              }}>
              Tentar novamente
            </button>
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

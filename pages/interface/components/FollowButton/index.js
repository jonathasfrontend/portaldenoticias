import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { Button, Flash } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

const TARGET_LABELS = {
  section: 'editoria',
  user: 'autor',
};

export default function FollowButton({ targetType, targetId, targetName, ...props }) {
  const { user, isLoading: isUserLoading } = useUser();
  const router = useRouter();
  const [isFollowing, setIsFollowing] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    if (!user) {
      setIsFollowing(false);
      return;
    }

    setIsFollowing(null);

    fetch('/api/v1/follows')
      .then((response) => (response.ok ? response.json() : []))
      .then((follows) => {
        if (isCancelled) return;

        setIsFollowing(
          follows.some((follow) => follow.target_type === targetType && follow.target_id === targetId),
        );
      })
      .catch(() => {
        if (!isCancelled) setIsFollowing(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [user, targetType, targetId]);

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
        variant={isFollowing ? 'default' : 'primary'}
        size="small"
        isLoading={isLoading}
        disabled={isBusy}
        onClick={handleClick}
        aria-pressed={Boolean(isFollowing)}
        {...props}>
        {isFollowing ? `Seguindo ${targetName ?? targetLabel}` : `Seguir ${targetName ?? targetLabel}`}
      </Button>
      {error && (
        <Flash variant="danger" sx={{ mt: 2 }}>
          {error}
        </Flash>
      )}
    </>
  );
}

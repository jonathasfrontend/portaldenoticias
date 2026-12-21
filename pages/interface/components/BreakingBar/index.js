import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Link } from '@/TabNewsUI';

const DISMISSED_KEY = 'breaking-bar-dismissed';

export default function BreakingBar() {
  const [dismissedId, setDismissedId] = useState(null);

  useEffect(() => {
    setDismissedId(sessionStorage.getItem(DISMISSED_KEY));
  }, []);

  const { data } = useSWR('/api/v1/home-slots?is_breaking=true', {
    revalidateOnFocus: false,
    refreshInterval: 60_000,
  });

  const breakingContents = data?.body ?? [];

  if (!breakingContents.length) {
    return null;
  }

  const breakingContent = breakingContents[0];

  if (!breakingContent || dismissedId === breakingContent.id) {
    return null;
  }

  function dismiss() {
    sessionStorage.setItem(DISMISSED_KEY, breakingContent.id);
    setDismissedId(breakingContent.id);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-full items-center gap-2 border-b border-primary/20 bg-primary px-3 py-2 text-primary-foreground sm:px-4">
      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap text-sm font-semibold">Plantão:</span>
      <Link
        href={`/${breakingContent.owner_username}/${breakingContent.slug}`}
        className="min-w-0 flex-1 truncate text-sm font-medium text-primary-foreground underline-offset-4 hover:text-primary-foreground hover:underline">
        {breakingContent.title}
      </Link>
      <button
        type="button"
        aria-label="Fechar faixa de plantão"
        onClick={dismiss}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-primary-foreground/80 transition-colors hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

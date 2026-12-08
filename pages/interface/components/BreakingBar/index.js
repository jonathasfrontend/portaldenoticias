import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, IconButton, Link, Text } from '@/TabNewsUI';
import { AlertFillIcon, XCircleFillIcon } from '@/TabNewsUI/icons';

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
    <Box
      role="status"
      aria-live="polite"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        width: '100%',
        px: [2, null, null, 4],
        py: 2,
        backgroundColor: 'attention.subtle',
        borderBottomWidth: 1,
        borderBottomStyle: 'solid',
        borderColor: 'attention.muted',
        color: 'fg.default',
      }}>
      <AlertFillIcon size={16} />
      <Text sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Plantão:</Text>
      <Link href={`/${breakingContent.owner_username}/${breakingContent.slug}`} sx={{ flex: 1 }}>
        {breakingContent.title}
      </Link>
      <IconButton
        aria-label="Fechar faixa de plantão"
        icon={XCircleFillIcon}
        variant="invisible"
        onClick={dismiss}
        size="small"
        sx={{ color: 'fg.muted' }}
      />
    </Box>
  );
}

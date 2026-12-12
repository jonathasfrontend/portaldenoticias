import { useMemo } from 'react';

import { Text } from '@/TabNewsUI';

export default function ReadTime({ text, ...props }) {
  const readTimeInMinutes = useMemo(() => {
    const wpm = 260;
    const wordsQuantity = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
    return `${Math.ceil(wordsQuantity / wpm)} min de leitura`;
  }, [text]);

  return (
    <Text sx={{ fontSize: 0, color: 'fg.muted' }} {...props}>
      {readTimeInMinutes}
    </Text>
  );
}

import { useMemo } from 'react';

export default function ReadTime({ text, ...props }) {
  const readTimeInMinutes = useMemo(() => {
    const wpm = 260;
    const wordsQuantity = text?.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
    return `${Math.ceil(wordsQuantity / wpm)} min de leitura`;
  }, [text]);

  return (
    <span className="text-xs text-muted-foreground" {...props}>
      {readTimeInMinutes}
    </span>
  );
}

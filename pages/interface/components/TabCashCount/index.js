import { Tooltip } from '@/TabNewsUI';
import { SquareFillIcon } from '@/TabNewsUI/icons';

export default function TabCashCount({ amount, direction, mode = 'tooltip', sx: _sx }) {
  const modes = {
    tooltip: {
      iconLabel: 'TabCash',
      iconSize: 16,
      text: amount?.toLocaleString('pt-BR'),
    },
    full: {
      iconSize: 20,
      text: `${amount?.toLocaleString('pt-BR')} TabCash`,
    },
  };

  const { iconLabel, iconSize, text } = modes[mode];

  const content = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm text-muted-foreground">
      <SquareFillIcon aria-label={iconLabel} fill="#2da44e" size={iconSize} />
      <span className="font-medium tabular-nums">{text}</span>
    </span>
  );

  if (mode === 'full') {
    return content;
  }

  return (
    <Tooltip text="TabCash" direction={direction ?? 's'}>
      {content}
    </Tooltip>
  );
}

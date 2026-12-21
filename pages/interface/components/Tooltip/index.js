import { TooltipContent, TooltipProvider, TooltipTrigger, Tooltip as UITooltip } from '@/ui/tooltip';

const SIDE_BY_DIRECTION = {
  n: 'top',
  s: 'bottom',
  e: 'right',
  w: 'left',
  ne: 'top',
  nw: 'top',
  se: 'bottom',
  sw: 'bottom',
};

export default function Tooltip({ children, label, text, direction = 's', side, sx: _sx, ...props }) {
  const content = label ?? text;
  const resolvedSide = side ?? SIDE_BY_DIRECTION[direction] ?? 'top';

  if (!content) return children;

  return (
    <TooltipProvider delayDuration={100}>
      <UITooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex" {...props}>
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent side={resolvedSide}>{content}</TooltipContent>
      </UITooltip>
    </TooltipProvider>
  );
}

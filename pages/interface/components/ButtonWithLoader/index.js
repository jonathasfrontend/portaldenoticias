import { Loader2 } from 'lucide-react';

import { Button } from '@/ui/button';

const variantMap = {
  primary: 'default',
  invisible: 'ghost',
  danger: 'destructive',
  default: 'outline',
};

const sizeMap = {
  small: 'sm',
  medium: 'default',
  large: 'lg',
};

const spaceScale = {
  0: '0px',
  1: '4px',
  2: '8px',
  3: '16px',
  4: '24px',
  5: '32px',
  6: '40px',
};

function sxToStyle(sxProp) {
  if (!sxProp || typeof sxProp !== 'object' || Array.isArray(sxProp)) return undefined;

  const style = {};

  if (sxProp.width !== undefined) style.width = sxProp.width;
  if (sxProp.justifySelf !== undefined) style.justifySelf = sxProp.justifySelf;
  if (sxProp.mt !== undefined) style.marginTop = spaceScale[sxProp.mt] ?? sxProp.mt;
  if (sxProp.mb !== undefined) style.marginBottom = spaceScale[sxProp.mb] ?? sxProp.mb;
  if (sxProp.ml !== undefined) style.marginLeft = spaceScale[sxProp.ml] ?? sxProp.ml;
  if (sxProp.mr !== undefined) style.marginRight = spaceScale[sxProp.mr] ?? sxProp.mr;

  return Object.keys(style).length > 0 ? style : undefined;
}

export default function ButtonWithLoader({
  children,
  disabled,
  isLoading,
  variant,
  size,
  className,
  style,
  sx: sxProp,
  ...props
}) {
  const mappedVariant = variant ? (variantMap[variant] ?? variant) : variant;
  const mappedSize = size ? (sizeMap[size] ?? size) : size;
  const compatStyle = { ...sxToStyle(sxProp), ...style };

  return (
    <Button
      {...props}
      variant={mappedVariant}
      size={mappedSize}
      className={className}
      disabled={isLoading || disabled}
      style={Object.keys(compatStyle).length > 0 ? compatStyle : undefined}>
      {isLoading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

import { cn } from '@/lib/utils';
import { Checkbox } from '@/ui/checkbox';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';

export default function FormField({
  label,
  name,
  type = 'text',
  error,
  checked,
  onChange,
  onCheckedChange,
  className,
  id,
  suggestion,
  description,
  ...props
}) {
  const fieldId = id || name;
  const errorMessage = typeof error === 'string' ? error : error?.message;
  const isCheckbox = type === 'checkbox';

  if (isCheckbox) {
    return (
      <div className={cn('space-y-2', className)}>
        <div className="flex items-start gap-3">
          <Checkbox
            id={fieldId}
            name={name}
            checked={!!checked}
            onCheckedChange={(value) => {
              const next = value === true;
              if (onCheckedChange) onCheckedChange(next);
              if (onChange) onChange({ target: { name, checked: next, type: 'checkbox', value: next } });
            }}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={errorMessage ? `${fieldId}-error` : undefined}
          />
          {label ? (
            <Label htmlFor={fieldId} className="text-sm font-normal leading-5 text-foreground">
              {label}
            </Label>
          ) : null}
        </div>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        {errorMessage ? (
          <p id={`${fieldId}-error`} className="text-sm text-destructive" role="alert">
            {errorMessage}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      {label ? (
        <Label htmlFor={fieldId} className="text-sm font-medium">
          {label}
        </Label>
      ) : null}
      <Input
        id={fieldId}
        name={name}
        type={type}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? `${fieldId}-error` : undefined}
        onChange={onChange}
        {...props}
      />
      {suggestion ? <p className="text-sm text-muted-foreground">{suggestion}</p> : null}
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {errorMessage ? (
        <p id={`${fieldId}-error`} className="text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

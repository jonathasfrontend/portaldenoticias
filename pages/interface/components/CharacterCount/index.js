export default function CharacterCount({ maxLength, value }) {
  const length = value?.length ?? 0;
  const over = length > maxLength;
  return (
    <span className={`ml-auto pl-1 text-xs ${over ? 'font-bold text-destructive' : 'text-muted-foreground'}`}>
      {length}/{maxLength}
    </span>
  );
}

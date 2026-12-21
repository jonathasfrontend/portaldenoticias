import { PlusIcon } from '@/TabNewsUI/icons';
import { Button } from '@/ui/button';

export default function EmptyState(props) {
  const { title, description, action, icon: Icon, isLoading } = props;
  if (isLoading) return null;

  return (
    <div className="mx-auto flex flex-col items-center justify-center gap-3 p-8 text-center">
      {Icon ? <Icon className="size-10 text-muted-foreground" size={40} /> : null}
      <h2 className="font-display text-2xl">{title}</h2>
      {description ? <p className="max-w-prose text-muted-foreground">{description}</p> : null}
      {action ? (
        <Button className="mt-2" onClick={action.onClick}>
          <PlusIcon size={16} />
          {action.text}
        </Button>
      ) : null}
    </div>
  );
}

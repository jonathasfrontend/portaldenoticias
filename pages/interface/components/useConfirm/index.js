import { useCallback } from 'react';
import { createRoot } from 'react-dom/client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/ui/alert-dialog';
import { buttonVariants } from '@/ui/button';

function ConfirmDialog({
  title,
  content,
  cancelButtonContent = 'Cancelar',
  confirmButtonContent = 'OK',
  confirmButtonType = 'normal',
  onResolve,
}) {
  const isDanger = confirmButtonType === 'danger';

  function close(result) {
    onResolve(result);
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) close(false);
      }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {content ? (
            <AlertDialogDescription asChild={typeof content !== 'string'}>
              {typeof content === 'string' ? content : <div>{content}</div>}
            </AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus={isDanger} onClick={() => close(false)}>
            {cancelButtonContent}
          </AlertDialogCancel>
          <AlertDialogAction
            autoFocus={!isDanger}
            className={isDanger ? buttonVariants({ variant: 'destructive' }) : undefined}
            onClick={(e) => {
              e.preventDefault();
              close(true);
            }}>
            {confirmButtonContent}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function useConfirm() {
  return useCallback((options) => {
    return new Promise((resolve) => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      function cleanup(result) {
        resolve(result);
        setTimeout(() => {
          root.unmount();
          container.remove();
        }, 0);
      }

      root.render(<ConfirmDialog {...options} onResolve={cleanup} />);
    });
  }, []);
}

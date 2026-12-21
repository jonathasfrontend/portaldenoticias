import { useRouter } from 'next/router';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { SearchIcon, XCircleFillIcon } from '@/TabNewsUI/icons';
import { Button } from '@/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/ui/dialog';
import { Input } from '@/ui/input';

export default function useSearchBox() {
  const [isOpen, setIsOpen] = useState(false);

  function onClickSearchButton() {
    setIsOpen(true);
  }

  function SearchIconButton({ className, ...props }) {
    return (
      <button
        type="button"
        aria-label="Pesquisar"
        onClick={onClickSearchButton}
        className={cn(
          'inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:hidden',
          className,
        )}
        {...props}>
        <SearchIcon size={18} />
      </button>
    );
  }

  function SearchBarButton({ className, ...props }) {
    return (
      <button
        type="button"
        onClick={onClickSearchButton}
        className={cn(
          'hidden h-9 w-[200px] items-center gap-2 rounded-full border border-input bg-background px-3 text-sm text-muted-foreground shadow-sm hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:inline-flex lg:w-[300px]',
          className,
        )}
        {...props}>
        <SearchIcon size={16} />
        <span>Pesquisar</span>
      </button>
    );
  }

  function SearchBarMenuItem({ className, ...props }) {
    return (
      <button
        type="button"
        onClick={onClickSearchButton}
        className={cn(
          'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          className,
        )}
        {...props}>
        <SearchIcon size={16} />
        <span>Pesquisar</span>
      </button>
    );
  }

  function SearchBoxOverlay() {
    const router = useRouter();
    const inputRef = useRef(null);
    const [query, setQuery] = useState('');

    function handleClose() {
      setIsOpen(false);
      setQuery('');
    }

    function handleSubmit(event) {
      event.preventDefault();

      const trimmedQuery = query.trim();
      if (!trimmedQuery) {
        inputRef.current?.focus();
        return;
      }

      handleClose();
      router.push(`/busca?q=${encodeURIComponent(trimmedQuery)}`);
    }

    return (
      <Dialog open={isOpen} onOpenChange={(open) => (open ? setIsOpen(true) : handleClose())}>
        <DialogContent className="max-w-[620px] gap-0 p-0 [&>button.absolute]:hidden" aria-label="Buscar no TabNews">
          <div className="flex items-center justify-between p-4 pb-2">
            <DialogTitle className="text-base font-semibold text-foreground">Buscar no TabNews</DialogTitle>
            <button
              type="button"
              aria-label="Fechar busca"
              onClick={handleClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              <XCircleFillIcon size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2 p-4 pt-2">
            <Input
              ref={inputRef}
              autoFocus
              type="search"
              name="q"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Título, autor ou editoria"
              aria-label="Termo de busca"
              className="flex-1"
            />
            <Button type="submit">
              <SearchIcon size={16} />
              <span>Buscar</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  return {
    onClickSearchButton,
    SearchBarButton,
    SearchBarMenuItem,
    SearchBoxOverlay,
    SearchIconButton,
  };
}

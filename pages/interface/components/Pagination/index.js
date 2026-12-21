import { Link } from '@/TabNewsUI';
import { ChevronLeftIcon, ChevronRightIcon } from '@/TabNewsUI/icons';

const pageLinkClassName =
  'inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground';
const disabledClassName =
  'inline-flex items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-medium text-muted-foreground opacity-60';

export default function Pagination({ previousPage, nextPage, basePath }) {
  const previousPageUrl = `${basePath}/${previousPage}`;
  const nextPageUrl = `${basePath}/${nextPage}`;

  return (
    <nav aria-label="Paginação" className="m-4 mb-2 flex w-full items-center justify-center gap-4 whitespace-nowrap">
      {previousPage ? (
        <Link className={pageLinkClassName} href={previousPageUrl} scroll={false}>
          <ChevronLeftIcon size={16} />
          Anterior
        </Link>
      ) : (
        <span className={disabledClassName} role="link" aria-disabled="true">
          <ChevronLeftIcon size={16} />
          Anterior
        </span>
      )}

      {nextPage ? (
        <Link className={pageLinkClassName} href={nextPageUrl}>
          Próximo
          <ChevronRightIcon size={16} />
        </Link>
      ) : (
        <span className={disabledClassName} role="link" aria-disabled="true">
          Próximo
          <ChevronRightIcon size={16} />
        </span>
      )}
    </nav>
  );
}

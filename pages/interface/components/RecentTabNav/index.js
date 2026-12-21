import Link from 'next/link';
import { useRouter } from 'next/router';

function Tab({ href, children }) {
  const router = useRouter();
  const hrefPath = typeof href === 'string' ? href : href.pathname.replace('[page]', String(href.query?.page ?? 1));
  const active = router.asPath?.startsWith(hrefPath.split('/[')[0]);
  return (
    <Link
      href={href}
      className={`inline-flex items-center border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
        active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
      }`}>
      {children}
    </Link>
  );
}

export default function RecentTabNav() {
  return (
    <nav className="mb-4 flex w-full gap-1 border-b border-border" aria-label="Conteúdo recente">
      <Tab
        href={{
          pathname: '/recentes/pagina/[page]',
          query: { page: 1 },
        }}>
        Publicações
      </Tab>
      <Tab
        href={{
          pathname: '/recentes/comentarios/[page]',
          query: { page: 1 },
        }}>
        Comentários
      </Tab>
      <Tab
        href={{
          pathname: '/recentes/classificados/[page]',
          query: { page: 1 },
        }}>
        Classificados
      </Tab>
      <Tab
        href={{
          pathname: '/recentes/todos/[page]',
          query: { page: 1 },
        }}>
        Todos
      </Tab>
    </nav>
  );
}

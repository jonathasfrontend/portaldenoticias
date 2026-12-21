import Link from 'next/link';
import { useRouter } from 'next/router';

function NavTab({ href, children, count }) {
  const router = useRouter();
  const path =
    typeof href === 'string'
      ? href
      : href?.pathname?.replace('[username]', router.query.username ?? '').replace('[page]', '1');
  const isActive = router.asPath?.split('?')[0] === (typeof href === 'string' ? href : path);

  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
        isActive ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
      }`}>
      {children}
      {count ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{count}</span> : null}
    </Link>
  );
}

export default function UserHeader({ username, children, rootContentCount, childContentCount, adContentCount }) {
  return (
    <>
      <div className="mb-4 flex w-full flex-wrap items-center gap-3">
        <h1 className="break-words font-display text-2xl font-semibold tracking-tight">{username}</h1>
        {children}
      </div>

      <nav className="mb-4 flex w-full gap-1 border-b border-border" aria-label="Seções do perfil">
        <NavTab href={`/${username}`}>Perfil</NavTab>

        <NavTab
          href={{
            pathname: '/[username]/conteudos/[page]',
            query: { username, page: 1 },
          }}
          count={rootContentCount ? rootContentCount.toLocaleString('pt-BR') : null}>
          Publicações
        </NavTab>

        <NavTab
          href={{
            pathname: '/[username]/comentarios/[page]',
            query: { username, page: 1 },
          }}
          count={childContentCount ? childContentCount.toLocaleString('pt-BR') : null}>
          Comentários
        </NavTab>

        <NavTab
          href={{
            pathname: '/[username]/classificados/[page]',
            query: { username, page: 1 },
          }}
          count={adContentCount ? adContentCount.toLocaleString('pt-BR') : null}>
          Classificados
        </NavTab>
      </nav>
    </>
  );
}

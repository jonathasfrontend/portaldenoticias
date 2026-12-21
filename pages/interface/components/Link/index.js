import NextLink from 'next/link';
import { useRouter } from 'next/router';

import { cn } from '@/lib/utils';

export default NextLink;

function isCurrentHref(router, href) {
  if (typeof href === 'string') {
    return router.asPath === href || router.pathname === href;
  }

  if (href && typeof href === 'object') {
    if (href.pathname && router.pathname !== href.pathname) return false;
    if (href.asPath && router.asPath !== href.asPath) return false;
    return router.pathname === href.pathname;
  }

  return false;
}

export function Link({
  href,
  children,
  className = undefined,
  sx: _sx = undefined,
  leadingVisual: _leadingVisual = undefined,
  prefetch = undefined,
  ...props
}) {
  return (
    <NextLink
      href={href}
      prefetch={prefetch ?? false}
      className={cn(
        'text-primary-strong underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      {...props}>
      {children}
    </NextLink>
  );
}

export function HeaderLink({
  href,
  children,
  className = undefined,
  sx: _sx = undefined,
  prefetch = undefined,
  ...props
}) {
  return (
    <NextLink
      href={href}
      prefetch={prefetch ?? false}
      className={cn(
        'inline-flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      {...props}>
      {children}
    </NextLink>
  );
}

export function NavItem({
  href,
  children,
  className = undefined,
  sx: _sx = undefined,
  leadingVisual: _leadingVisual = undefined,
  prefetch = undefined,
  ...props
}) {
  const router = useRouter();
  const isCurrent = isCurrentHref(router, href);

  return (
    <NextLink
      href={href}
      prefetch={prefetch ?? false}
      aria-current={isCurrent ? 'page' : false}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        isCurrent && 'bg-accent font-medium',
        className,
      )}
      {...props}>
      {children}
    </NextLink>
  );
}

export function TabNavLink({
  href,
  children,
  className = undefined,
  sx: _sx = undefined,
  prefetch = undefined,
  ...props
}) {
  const router = useRouter();
  const isCurrent = isCurrentHref(router, href);

  return (
    <NextLink
      href={href}
      prefetch={prefetch ?? false}
      aria-current={isCurrent ? 'page' : false}
      className={cn(
        'inline-flex items-center border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        isCurrent && 'border-primary font-medium text-foreground',
        className,
      )}
      {...props}>
      {children}
    </NextLink>
  );
}

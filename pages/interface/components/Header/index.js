import { useRouter } from 'next/router';
import { useState } from 'react';

import { cn } from '@/lib/utils';
import {
  HeaderLink,
  PushSubscribe,
  TabCashCount,
  TabCoinCount,
  ThemeSelector,
  ThemeSwitcher,
  Tooltip,
  useSearchBox,
} from '@/TabNewsUI';
import { CgTab, GearIcon, ListUnorderedIcon, PersonIcon, PlusIcon, SignOutIcon } from '@/TabNewsUI/icons';
import { Button } from '@/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/ui/sheet';
import { useMediaQuery, useUser } from 'pages/interface';

function getInitials(username) {
  if (!username) return '?';
  const parts = String(username).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function MenuLink({ href, children, onClick, className }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-2 text-sm text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}>
      {children}
    </a>
  );
}

export default function HeaderComponent() {
  const isScreenSmall = useMediaQuery('(max-width: 440px)');
  const { user, isLoading, logout } = useUser();
  const { asPath, pathname } = useRouter();
  const { SearchBarButton, SearchBarMenuItem, SearchBoxOverlay, SearchIconButton } = useSearchBox();
  const [isOpenMenu, setIsOpenMenu] = useState(false);

  const loginUrl =
    !asPath || user || pathname.startsWith('/cadastro')
      ? '/login'
      : pathname.startsWith('/login')
        ? asPath
        : `/login?redirect=${asPath}`;

  const canListUsers = user?.features.includes('read:user:list');

  function closeMenu() {
    setIsOpenMenu(false);
  }

  const menuContent = (onNavigate) => (
    <div className="flex flex-col gap-1">
      <MenuLink href={`/${user.username}`} onClick={onNavigate} className="font-medium">
        <PersonIcon size={16} />
        <span className="truncate">{user.username}</span>
      </MenuLink>

      {canListUsers && (
        <MenuLink href="/moderacao/usuarios/1" onClick={onNavigate}>
          <ListUnorderedIcon size={16} />
          <span>Usuários</span>
        </MenuLink>
      )}

      <div className="my-1 h-px bg-border" />

      <MenuLink href="/publicar" onClick={onNavigate}>
        <PlusIcon size={16} />
        <span>Novo conteúdo</span>
      </MenuLink>

      <MenuLink href={`/${user.username}/conteudos/1`} onClick={onNavigate}>
        <ListUnorderedIcon size={16} />
        <span>Meus conteúdos</span>
      </MenuLink>

      <MenuLink href="/feed" onClick={onNavigate}>
        <ListUnorderedIcon size={16} />
        <span>Meu feed</span>
      </MenuLink>

      <MenuLink href="/assinatura" onClick={onNavigate}>
        <span className="pl-6">Assinatura</span>
      </MenuLink>

      <MenuLink href="/perfil" onClick={onNavigate}>
        <GearIcon size={16} />
        <span>Editar perfil</span>
      </MenuLink>

      <MenuLink href="/conta/seguranca" onClick={onNavigate}>
        <span className="pl-6">Segurança</span>
      </MenuLink>

      <div className="my-1 h-px bg-border" />

      {isScreenSmall && (
        <>
          <div className="px-1 py-1">
            <SearchBarMenuItem />
          </div>
          <div className="my-1 h-px bg-border" />
        </>
      )}

      <div className="px-2 py-2">
        <ThemeSelector onSelect={() => onNavigate?.()} className="flex items-center gap-2" />
      </div>

      <div className="my-1 h-px bg-border" />

      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          logout();
        }}
        className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-red-600 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:text-red-400">
        <SignOutIcon size={16} />
        <span>Deslogar</span>
      </button>
    </div>
  );

  return (
    <header
      id="header"
      className="sticky top-0 z-40 min-w-max border-b border-border bg-background/85 backdrop-blur-md">
      <SearchBoxOverlay />
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4">
        <nav className="flex min-w-0 flex-1 items-center gap-1" aria-label="Principal">
          <HeaderLink
            href="/"
            aria-label="Página inicial Relevantes"
            aria-current={asPath === '/' ? 'page' : false}
            className="mr-2 gap-2 text-foreground hover:text-foreground">
            <CgTab size={32} />
            <span className="hidden font-display text-base font-semibold tracking-tight sm:inline">
              <span>Tab</span>
              <span className="text-primary">News</span>
            </span>
          </HeaderLink>

          <HeaderLink
            href="/"
            aria-current={asPath === '/' ? 'page' : false}
            className={cn(
              'ml-1 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground',
              (asPath === '/' || asPath.startsWith('/pagina')) &&
                'font-medium text-foreground underline underline-offset-[6px]',
            )}>
            Relevantes
          </HeaderLink>

          <HeaderLink
            href="/recentes/pagina/1"
            aria-current={asPath === '/recentes/pagina/1' ? 'page' : false}
            className={cn(
              'rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground',
              asPath.startsWith('/recentes') && 'font-medium text-foreground underline underline-offset-[6px]',
            )}>
            Recentes
          </HeaderLink>
        </nav>

        {!isLoading && !(isScreenSmall && user) && (
          <div className="flex items-center">
            <SearchBarButton />
            <SearchIconButton />
          </div>
        )}

        {!isLoading && !user && (
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            {!isScreenSmall && (
              <>
                <HeaderLink href={loginUrl} className="px-2 py-1.5">
                  Login
                </HeaderLink>
                <HeaderLink href="/cadastro" className="px-2 py-1.5">
                  Cadastrar
                </HeaderLink>
              </>
            )}
            {isScreenSmall && (
              <HeaderLink href={loginUrl} className="px-2 py-1.5">
                Entrar
              </HeaderLink>
            )}
          </div>
        )}

        {user && (
          <div className="flex items-center gap-2">
            {!isScreenSmall && (
              <Tooltip text="Publicar novo conteúdo" direction="s">
                <HeaderLink
                  href="/publicar"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label="Publicar novo conteúdo">
                  <PlusIcon size={18} />
                </HeaderLink>
              </Tooltip>
            )}

            <div className="flex items-center gap-1 text-xs font-bold text-foreground">
              <TabCoinCount amount={user.tabcoins} />
            </div>

            <div className="flex items-center gap-1 text-xs font-bold text-foreground">
              <TabCashCount amount={user.tabcash} />
            </div>

            <div className="flex items-center">
              <PushSubscribe user={user} />
            </div>

            {isScreenSmall ? (
              <Sheet open={isOpenMenu} onOpenChange={setIsOpenMenu}>
                <SheetTrigger asChild>
                  <Button
                    aria-label="Abrir o menu"
                    variant="ghost"
                    className="h-9 w-9 rounded-full p-0 text-foreground hover:bg-accent">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                      {getInitials(user.username)}
                    </span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[300px] sm:max-w-sm">
                  <SheetHeader>
                    <SheetTitle>Menu</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4">{menuContent(closeMenu)}</div>
                </SheetContent>
              </Sheet>
            ) : (
              <DropdownMenu open={isOpenMenu} onOpenChange={setIsOpenMenu}>
                <DropdownMenuTrigger asChild>
                  <Button
                    aria-label="Abrir o menu"
                    variant="ghost"
                    className="h-9 w-9 rounded-full p-0 text-foreground hover:bg-accent">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                      {getInitials(user.username)}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 p-2">
                  <MenuLink href={`/${user.username}`} onClick={closeMenu} className="font-medium">
                    <PersonIcon size={16} />
                    <span className="truncate">{user.username}</span>
                  </MenuLink>

                  {canListUsers && (
                    <MenuLink href="/moderacao/usuarios/1" onClick={closeMenu}>
                      <ListUnorderedIcon size={16} />
                      <span>Usuários</span>
                    </MenuLink>
                  )}

                  <DropdownMenuSeparator />

                  <MenuLink href="/publicar" onClick={closeMenu}>
                    <PlusIcon size={16} />
                    <span>Novo conteúdo</span>
                  </MenuLink>

                  <MenuLink href={`/${user.username}/conteudos/1`} onClick={closeMenu}>
                    <ListUnorderedIcon size={16} />
                    <span>Meus conteúdos</span>
                  </MenuLink>

                  <MenuLink href="/feed" onClick={closeMenu}>
                    <ListUnorderedIcon size={16} />
                    <span>Meu feed</span>
                  </MenuLink>

                  <MenuLink href="/assinatura" onClick={closeMenu}>
                    <span className="pl-6">Assinatura</span>
                  </MenuLink>

                  <MenuLink href="/perfil" onClick={closeMenu}>
                    <GearIcon size={16} />
                    <span>Editar perfil</span>
                  </MenuLink>

                  <MenuLink href="/conta/seguranca" onClick={closeMenu}>
                    <span className="pl-6">Segurança</span>
                  </MenuLink>

                  <DropdownMenuSeparator />

                  <div className="px-2 py-2">
                    <ThemeSelector onSelect={() => closeMenu()} className="flex items-center gap-2" />
                  </div>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    onSelect={() => {
                      closeMenu();
                      logout();
                    }}
                    className="cursor-pointer text-red-600 focus:text-red-600 dark:text-red-400">
                    <SignOutIcon size={16} />
                    <span>Deslogar</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

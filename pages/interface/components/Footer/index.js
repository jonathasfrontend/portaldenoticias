import { Link } from '@/MarcoUI';
import { CgTab } from '@/MarcoUI/icons';

const footerLinks = [
  { href: '/faq', label: 'FAQ' },
  { href: '/privacidade', label: 'Privacidade' },
  { href: '/recentes/rss', label: 'RSS' },
  { href: '/status', label: 'Status' },
  { href: '/termos-de-uso', label: 'Termos de Uso' },
];

export default function Footer(props) {
  return (
    <footer className="mt-24 border-t border-border py-10" {...props}>
      <div className="mx-auto flex w-full max-w-5xl flex-col-reverse items-center justify-center gap-6 px-4 sm:px-6 lg:flex-row lg:justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link
            href="/"
            aria-label="Voltar para a página inicial"
            className="inline-flex items-center text-muted-foreground hover:text-foreground">
            <CgTab size={26} />
          </Link>
          <span className="font-display text-base font-semibold text-foreground">MARCO</span>
          <span aria-hidden="true">·</span>
          <span>&copy; {new Date().getFullYear()}</span>
        </div>

        <nav aria-label="Links institucionais">
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            {footerLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground no-underline hover:text-foreground hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

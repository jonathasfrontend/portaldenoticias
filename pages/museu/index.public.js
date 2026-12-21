import { DefaultLayout, Link } from '@/TabNewsUI';

function ExternalLink({ href, children }) {
  return (
    <a
      href={href}
      className="text-primary-strong underline underline-offset-4 hover:text-primary"
      target="_blank"
      rel="noopener noreferrer">
      {children}
    </a>
  );
}

export default function Page() {
  return (
    <DefaultLayout
      metadata={{
        title: 'Museu',
        description: 'Esta página é humilde, porém traz coisas muito importantes da história do TabNews.',
      }}>
      <article className="mx-auto w-full max-w-2xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Museu TabNews</h1>
        <p className="mb-6 text-muted-foreground">
          Esta página é humilde, porém traz coisas{' '}
          <strong className="font-semibold text-foreground">muito importantes</strong> da história do TabNews.
        </p>

        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">Artigo</h2>
        <ul className="mb-8 list-disc space-y-2 pl-6 text-sm">
          <li>
            <Link
              href="/museu/evolucao-do-tabnews"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              A Evolução do TabNews — da Concepção ao Lançamento
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/gabrielsozinho">Gabriel Sozinho</ExternalLink>
          </li>
        </ul>

        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">
          Primeiras interfaces e Provas de Conceito (POC)
        </h2>

        <ul className="list-disc space-y-2 pl-6 text-sm">
          <li>
            <Link
              href="/museu/init.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Primeira Home Oficial (Init)
            </Link>{' '}
            feito pelos Membros da Turma
          </li>
          <li>
            <Link
              href="/museu/construction-01.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Em Construção POC #01
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/rodrigoKulb">Rodrigo Kulb</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/construction-03.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Em Construção POC #03
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/brunofamiliar">Bruno Familiar</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-01.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #01
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-02.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #02
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-03.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #03
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-04.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #04
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-05.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #05
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-06.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #06
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-07.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #07
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-08.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #08
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-09.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #09 - Dark Mode
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/pscruzzz">Pedro Cruz</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-10.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #10
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/peguimasid">Guilhermo Masid</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-10-mobile.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #10 - Mobile
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/rodrigoKulb">Rodrigo Kulb</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-11.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #11
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/pscruzzz">Pedro Cruz</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/home-12.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Home POC #12
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/luantoningalvan">Luan Tonin Galvan</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/post-01.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Post POC #01
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/filipedeschamps">Filipe Deschamps</ExternalLink>
          </li>
          <li>
            <Link
              href="/museu/post-02.html"
              className="text-primary-strong underline underline-offset-4 hover:text-primary">
              Post POC #02
            </Link>{' '}
            feito por <ExternalLink href="https://github.com/pscruzzz">Pedro Cruz</ExternalLink>
          </li>
        </ul>
      </article>
    </DefaultLayout>
  );
}

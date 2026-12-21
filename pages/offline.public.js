import { DefaultLayout, Link } from '@/TabNewsUI';
import Head from 'pages/interface/components/Head';

export default function Offline() {
  return (
    <DefaultLayout>
      <Head
        metadata={{
          title: 'Sem conexão',
          description: 'Você está offline.',
          noIndex: true,
        }}
      />

      <div className="mx-auto max-w-2xl px-3 py-10">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Você está offline</h1>

        <p className="mb-4 text-muted-foreground">
          Não foi possível carregar esta página agora. As páginas que você já visitou continuam disponíveis quando a
          conexão volta a cair; matérias novas precisam de internet.
        </p>

        <p>
          <Link href="/" className="text-primary-strong underline underline-offset-4 hover:text-primary">
            Tentar a página inicial novamente
          </Link>
        </p>
      </div>
    </DefaultLayout>
  );
}

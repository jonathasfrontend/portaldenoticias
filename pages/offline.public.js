import { Box, DefaultLayout, Link, Text } from '@/TabNewsUI';
import Head from 'pages/interface/components/Head';

// Shell offline do PWA (Fase 3, Item 6). O service worker (`public/sw.js`)
// pré-cacheia esta página na instalação e a devolve quando uma navegação
// falha sem cópia em cache — nunca tela branca.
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

      <Box sx={{ maxWidth: '40rem', marginX: 'auto', px: 3, py: 6 }}>
        <Text as="h1" sx={{ fontSize: 3, mb: 3 }}>
          Você está offline
        </Text>

        <Text as="p" sx={{ mb: 3 }}>
          Não foi possível carregar esta página agora. As páginas que você já visitou continuam disponíveis quando a
          conexão volta a cair; matérias novas precisam de internet.
        </Text>

        <Text as="p">
          <Link href="/">Tentar a página inicial novamente</Link>
        </Text>
      </Box>
    </DefaultLayout>
  );
}

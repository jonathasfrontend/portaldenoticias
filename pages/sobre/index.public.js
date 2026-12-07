import { Box, DefaultLayout, Heading, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `O TabNews é uma plataforma de notícias e discussões sobre tecnologia, mantida pela comunidade e comprometida com **conteúdo de valor concreto**.

## O que fazemos

Publicamos notícias, análises, opiniões e tutoriais sobre tecnologia, com identificação clara do gênero editorial de cada matéria e da editoria responsável.

## Como trabalhamos

- **Transparência:** erros são corrigidos publicamente e registrados no fim da matéria.
- **Independência:** a linha editorial não é vendida. Conteúdo patrocinado é identificado como anúncio.
- **Privacidade:** coletamos o mínimo necessário para operar e proteger o serviço. Analytics só roda com consentimento.
- **Participação:** qualquer pessoa pode publicar, comentar e qualificar conteúdos.

## Contato

Dúvidas, sugestões e relatos de erro podem ser enviados pela página de [contato](/contato).`;
  return (
    <DefaultLayout metadata={{ title: 'Sobre' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1">Sobre</Heading>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </Box>
    </DefaultLayout>
  );
}

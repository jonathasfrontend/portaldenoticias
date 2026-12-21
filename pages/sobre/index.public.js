import { DefaultLayout, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `O TabNews é uma plataforma de notícias e discussões sobre tecnologia, mantida pela comunidade e comprometida com **conteúdo de valor concreto**.

## O que fazemos

Publicamos notícias, análises, opiniões e tutoriais sobre tecnologia, com identificação clara do gênero editorial de cada matéria e da editoria responsável.

## Como trabalhamos

- **Transparência:** erros são corrigidos publicamente e registrados no fim da matéria.
- **Independência:** a linha editorial não é vendida. Conteúdo patrocinado é identificado como anúncio.
- **Privacidade:** coletamos o mínimo necessário para operar e proteger o serviço. Analytics só roda com consentimento.
- **Participação:** qualquer pessoa pode publicar, comentar e qualificar conteúdos.

## Política de anúncios

Anúncios são identificados com o rótulo **Publicidade** em qualquer posição do site e nunca entram no ranking orgânico de conteúdos. Os espaços publicitários são limitados a um anúncio a cada cinco itens nas listagens, e a linha editorial permanece independente dos anunciantes.

## Assinatura

Análises marcadas como exclusivas para assinantes exibem um trecho inicial aberto; o texto completo fica disponível para quem possui assinatura ativa. Motores de busca e leitores sem JavaScript recebem a matéria completa, preservando o acesso à informação.

## Contato

Dúvidas, sugestões e relatos de erro podem ser enviados pela página de [contato](/contato).`;
  return (
    <DefaultLayout metadata={{ title: 'Sobre' }}>
      <article className="mx-auto w-full max-w-2xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Sobre</h1>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </article>
    </DefaultLayout>
  );
}

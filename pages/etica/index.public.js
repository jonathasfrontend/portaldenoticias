import { DefaultLayout, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `Esta é a política editorial do TabNews. Ela vale para todo conteúdo publicado nas editorias do site.

## Princípios

1. **Precisão:** fatos são verificados antes da publicação. Quando não for possível confirmar, o texto deve dizer isso de forma explícita.
2. **Correção:** erros factuais são corrigidos com registro público, sem apagar o histórico.
3. **Independência:** a cobertura não é alterada por interesse comercial, político ou de anunciantes.
4. **Identificação:** notícia, análise, opinião e tutorial são identificados por selo editorial.
5. **Fontes:** sempre que possível, a matéria aponta a fonte original dos dados e das declarações.

## Conflito de interesses

Autores e editores devem declarar qualquer vínculo com organizações citadas na matéria. Conteúdo patrocinado é sempre identificado como anúncio e não recebe tratamento editorial.

## Denúncias

Relatos de erro, parcialidade ou violação desta política devem ser enviados pela página de [contato](/contato).`;
  return (
    <DefaultLayout metadata={{ title: 'Ética e princípios editoriais' }}>
      <article className="mx-auto w-full max-w-2xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Ética e princípios editoriais</h1>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </article>
    </DefaultLayout>
  );
}

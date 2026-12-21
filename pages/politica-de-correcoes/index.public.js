import { DefaultLayout, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `O TabNews corrige erros de forma pública. Toda matéria corrigida exibe, no fim do texto, o registro da correção e a data da última atualização.

## Quando corrigimos

- Erro factual: nome, data, número, cargo ou declaração incorreta.
- Contexto faltante que altera a interpretação do fato.
- Link, imagem ou legenda incorreta.

## Como corrigimos

1. O texto é atualizado com a informação correta.
2. Uma nota de correção é publicada no fim da matéria, descrevendo o que foi alterado.
3. A data de atualização é exibida junto à data de publicação.

Correções não apagam o histórico: o registro permanece visível na página da matéria.

## Como pedir uma correção

Envie o link da matéria e a descrição do erro pela página de [contato](/contato). Também é possível usar o campo de correção disponível para autores e editores.

## Erros graves

Quando o erro compromete a matéria como um todo, a correção é destacada no topo do texto e a matéria pode ser retirada de circulação enquanto é revisada.`;
  return (
    <DefaultLayout metadata={{ title: 'Política de correções' }}>
      <article className="mx-auto w-full max-w-2xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Política de correções</h1>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </article>
    </DefaultLayout>
  );
}

import { Box, DefaultLayout, Heading, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `O expediente reúne as pessoas responsáveis pela operação editorial e técnica do TabNews.

## Edição

- **Editor-chefe:** responde pela linha editorial, pela política de correções e pela relação com autores.
- **Editores de editoria:** respondem pela apuração e publicação de cada editoria.

## Tecnologia

- **Equipe de engenharia:** mantém a plataforma, a segurança e a infraestrutura.
- **Suporte:** atende solicitações de conta, privacidade e correções.

## Como falar com o expediente

- Correções e erros: página de [contato](/contato) ou campo de correção na matéria.
- Privacidade e dados pessoais: página de [contato](/contato), indicando o assunto "Privacidade".
- Segurança: relatos privados pelo e-mail informado nos [Termos de Uso](/termos-de-uso).

Os nomes e funções individuais são publicados conforme autorização de cada responsável.`;
  return (
    <DefaultLayout metadata={{ title: 'Expediente' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1">Expediente</Heading>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </Box>
    </DefaultLayout>
  );
}

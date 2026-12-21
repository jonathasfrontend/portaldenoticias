import { DefaultLayout, Viewer } from '@/TabNewsUI';

export default function Page() {
  const body = `Esta política descreve quais dados o TabNews coleta, para que servem e como você pode controlá-los, em conformidade com a Lei Geral de Proteção de Dados (LGPD).

## Dados que coletamos

- **Conta:** nome de usuário, e-mail e senha (armazenada com hash). Opcionalmente, segredo de autenticação em dois fatores.
- **Conteúdo:** publicações, comentários e qualificações que você cria.
- **Registros técnicos:** endereço IP, data e hora de acesso, usados para segurança e prevenção de abuso.

## Cookies e analytics

Usamos cookies estritamente necessários para manter sua sessão autenticada. Esses cookies não dependem de consentimento.

O analytics de audiência (Umami, sem cookies de rastreamento pessoal) só é carregado **após o seu consentimento** no banner exibido na primeira visita. Se você recusar, nenhum script de analytics é carregado. A escolha fica salva no seu navegador e pode ser alterada limpando os dados do site.

## Compartilhamento

Não vendemos dados pessoais. Informações só são compartilhadas quando exigidas por lei ou necessárias para operar o serviço (por exemplo, provedores de infraestrutura e envio de e-mail).

## Seus direitos

Você pode solicitar acesso, correção ou exclusão dos seus dados pela página de [contato](/contato). A exclusão da conta remove seus dados pessoais, preservando o histórico público de conteúdos conforme os [Termos de Uso](/termos-de-uso).

## Segurança

Adotamos medidas técnicas para proteger os dados, incluindo criptografia de senhas, autenticação em dois fatores opcional e restrição de acesso administrativo.`;
  return (
    <DefaultLayout metadata={{ title: 'Política de privacidade' }}>
      <article className="mx-auto w-full max-w-2xl">
        <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Política de privacidade</h1>
        <Viewer areLinksTrusted value={body} clobberPrefix="" />
      </article>
    </DefaultLayout>
  );
}

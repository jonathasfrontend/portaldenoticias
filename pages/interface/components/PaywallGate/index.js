import useSWR from 'swr';

import Viewer from '@/Markdown';

// O HTML servido já chega truncado pelo servidor (Task 8); o corte no cliente
// mantém o teaser enquanto o fetch autenticado do texto completo não responde.
const PREVIEW_PARAGRAPHS = 3;

function truncateMarkdown(body, paragraphs) {
  if (typeof body !== 'string') {
    return body;
  }

  const blocks = body.split(/\n{2,}/);

  if (blocks.length <= paragraphs) {
    return body;
  }

  return blocks.slice(0, paragraphs).join('\n\n');
}

export default function PaywallGate({ body, clobberPrefix, isPremium, fullBodyUrl }) {
  // Sem acesso (401/403) o fetch falha e o CTA aparece; enquanto carrega, o
  // teaser fica sozinho para o leitor não ver um paywall piscar na tela.
  const { data, error } = useSWR(isPremium ? fullBodyUrl : null, {
    revalidateOnFocus: false,
  });

  // O SWRFetcher global (pages/_app.public.js) embrulha toda resposta como
  // { body: <json>, headers }, e a rota /full devolve { body: '<texto>' }.
  // Logo o texto completo mora em data.body.body.
  const fullBody = typeof data?.body?.body === 'string' ? data.body.body : null;

  if (!isPremium || fullBody) {
    return <Viewer value={fullBody ?? body} clobberPrefix={clobberPrefix} />;
  }

  const preview = truncateMarkdown(body, PREVIEW_PARAGRAPHS);

  return (
    <div>
      <Viewer value={preview} clobberPrefix={clobberPrefix} />

      {error && (
        <div className="paywall mt-3 rounded-2xl border border-border bg-muted/60 p-6 text-center">
          <p className="mb-2 font-semibold">Esta análise é exclusiva para assinantes.</p>
          <p className="mb-4 text-muted-foreground">
            Assine para continuar lendo o texto completo e apoiar o jornalismo independente.
          </p>
          <a
            href="/assinatura"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            Assinar e continuar lendo
          </a>
        </div>
      )}
    </div>
  );
}

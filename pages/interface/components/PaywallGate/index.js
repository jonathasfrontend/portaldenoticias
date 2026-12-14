import useSWR from 'swr';

import { Box, Button, Text, Viewer } from '@/TabNewsUI';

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
    <Box>
      <Viewer value={preview} clobberPrefix={clobberPrefix} />

      {error && (
        <Box
          className="paywall"
          sx={{
            mt: 3,
            p: 4,
            textAlign: 'center',
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: 'border.default',
            borderRadius: '6px',
            background: 'canvas.subtle',
          }}>
          <Text as="p" sx={{ fontWeight: 'semibold', mb: 2 }}>
            Esta análise é exclusiva para assinantes.
          </Text>
          <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
            Assine para continuar lendo o texto completo e apoiar o jornalismo independente.
          </Text>
          <Button as="a" href="/assinatura" variant="primary">
            Assinar e continuar lendo
          </Button>
        </Box>
      )}
    </Box>
  );
}

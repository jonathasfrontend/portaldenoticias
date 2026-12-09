import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, Text, Viewer } from '@/TabNewsUI';

// O HTML servido sempre contém a matéria inteira (o site é estático); o corte
// acontece só no cliente. Assim o Googlebot e qualquer leitor sem JavaScript
// continuam vendo o texto completo, enquanto o visitante comum vê o teaser.
const PREVIEW_PARAGRAPHS = 3;
const BOT_PATTERN =
  /googlebot|google-inspectiontool|bingbot|slurp|duckduckbot|baiduspider|yandexbot|applebot|petalbot|facebookexternalhit|twitterbot|linkedinbot|ia_archiver/i;

function isBotUserAgent(userAgent) {
  return typeof userAgent === 'string' && BOT_PATTERN.test(userAgent);
}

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

export default function PaywallGate({ body, clobberPrefix, isPremium }) {
  const [isClient, setIsClient] = useState(false);
  const [isBot, setIsBot] = useState(false);

  const { data, error } = useSWR(isPremium && isClient ? '/api/v1/billing/entitlements' : null, {
    revalidateOnFocus: true,
    refreshInterval: 60_000,
  });

  useEffect(() => {
    setIsClient(true);
    setIsBot(isBotUserAgent(window.navigator?.userAgent));
  }, []);

  const hasAccess = Boolean(data?.body?.has_active_entitlement) && !error;

  if (!isPremium || !isClient || isBot || hasAccess) {
    return <Viewer value={body} clobberPrefix={clobberPrefix} />;
  }

  const preview = truncateMarkdown(body, PREVIEW_PARAGRAPHS);

  return (
    <Box>
      <Viewer value={preview} clobberPrefix={clobberPrefix} />

      <Box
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
    </Box>
  );
}

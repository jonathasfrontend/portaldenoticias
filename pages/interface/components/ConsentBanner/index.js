import { useEffect, useState } from 'react';

import { Box, Button, Link, Text } from '@/TabNewsUI';

export const CONSENT_STORAGE_KEY = 'tabnews-analytics-consent';

export function readAnalyticsConsent() {
  try {
    return localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeAnalyticsConsent(value) {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, value);
  } catch {
    // Sem localStorage (modo privado restrito), a escolha vale só para a sessão.
  }
}

export default function ConsentBanner({ onDecide }) {
  // Visível por padrão: o banner precisa estar no HTML estático (é o LCP
  // mobile medido); usuários com decisão salva o veem só até a hidratação.
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (readAnalyticsConsent() !== null) {
      setIsVisible(false);
    }
  }, []);

  function decide(value) {
    writeAnalyticsConsent(value);
    setIsVisible(false);
    onDecide?.(value);
  }

  if (!isVisible) {
    return null;
  }

  return (
    <Box
      as="section"
      aria-label="Consentimento de cookies"
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        p: 3,
        backgroundColor: 'canvas.overlay',
        borderTopWidth: 1,
        borderTopStyle: 'solid',
        borderColor: 'border.default',
        boxShadow: 'shadow.medium',
      }}>
      <Text sx={{ maxWidth: '60ch', fontSize: 1 }}>
        Usamos cookies necessários para manter sua sessão. O analytics de audiência só é carregado com o seu
        consentimento. Saiba mais na{' '}
        <Link href="/privacidade" sx={{ color: 'accent.fg' }}>
          política de privacidade
        </Link>
        .
      </Text>

      <Box sx={{ display: 'flex', gap: 2 }}>
        <Button variant="invisible" onClick={() => decide('rejected')}>
          Recusar
        </Button>
        <Button variant="primary" onClick={() => decide('accepted')}>
          Aceitar
        </Button>
      </Box>
    </Box>
  );
}

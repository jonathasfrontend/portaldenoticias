import { useEffect, useState } from 'react';

import { Link } from '@/TabNewsUI';
import { Button } from '@/ui/button';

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
    <section
      aria-label="Consentimento de cookies"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-2xl border border-border bg-background p-5 shadow-lg">
      <p className="text-sm text-foreground">
        Usamos cookies necessários para manter sua sessão. O analytics de audiência só é carregado com o seu
        consentimento. Saiba mais na{' '}
        <Link href="/privacidade" className="font-medium text-primary-strong underline underline-offset-4">
          política de privacidade
        </Link>
        .
      </p>

      <div className="mt-4 flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => decide('rejected')}>
          Recusar
        </Button>
        <Button type="button" onClick={() => decide('accepted')}>
          Aceitar
        </Button>
      </div>
    </section>
  );
}

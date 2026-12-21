import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { ButtonWithLoader, DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { createErrorMessage, useUser } from 'pages/interface';

const PLAN_LABELS = {
  monthly: 'Mensal',
  annual: 'Anual',
};

export default function AssinaturaPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser();
  const { data: configuration } = useSWR('/api/v1/configuration', { revalidateOnFocus: false });
  const billingProvider = configuration?.body?.billing_provider ?? 'dev';

  // Derivado do router (sem useState): reaparece quando o router hidratar a query.
  const checkoutFlash =
    router.query.checkout === 'sucesso'
      ? {
          variant: 'default',
          text: 'Pagamento recebido. A assinatura será ativada assim que o pagamento for confirmado pelo gateway.',
        }
      : router.query.checkout === 'cancelado'
        ? { variant: 'warning', text: 'Checkout cancelado. Nenhuma cobrança foi feita.' }
        : null;

  const [hasEntitlement, setHasEntitlement] = useState(false);
  const { data, mutate } = useSWR(user ? '/api/v1/billing/entitlements' : null, {
    revalidateOnFocus: true,
    // Revalidação curta só enquanto aguarda o webhook confirmar o pagamento.
    refreshInterval: hasEntitlement || router.query.checkout !== 'sucesso' ? 0 : 5_000,
  });

  const [plan, setPlan] = useState('monthly');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const entitlement = data?.body?.entitlement;

  useEffect(() => {
    if (entitlement) {
      setHasEntitlement(true);
    }
  }, [entitlement]);

  async function handleSubscribe() {
    setMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });

      const responseBody = await response.json();

      if (!response.ok) {
        if (response.status === 409) {
          setMessage({ variant: 'warning', text: 'Você já possui uma assinatura ativa.' });
          mutate();
          return;
        }

        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      if (/^https?:\/\//i.test(responseBody.checkout_url ?? '')) {
        window.location.assign(responseBody.checkout_url);
        return;
      }

      setMessage({ variant: 'success', text: 'Assinatura ativada. Obrigado por apoiar o jornalismo independente!' });
      mutate();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível iniciar a assinatura. Tente novamente.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const flash = message ?? checkoutFlash;

  const alertVariant = flash?.variant === 'danger' ? 'destructive' : 'default';

  return (
    <DefaultLayout metadata={{ title: 'Assinatura' }}>
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Assinatura</h1>
          <p className="text-muted-foreground">
            Assine para ler as análises completas do portal e apoiar o jornalismo independente.
          </p>
        </div>

        {flash && (
          <Alert variant={alertVariant}>
            <AlertDescription>{flash.text}</AlertDescription>
          </Alert>
        )}

        {!isUserLoading && !user && (
          <Alert>
            <AlertDescription>
              Faça{' '}
              <Link
                href="/login?redirect=/assinatura"
                className="font-medium text-primary-strong underline underline-offset-4">
                login
              </Link>{' '}
              para assinar.
            </AlertDescription>
          </Alert>
        )}

        {user && entitlement && (
          <section className="rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-6">
            <h2 className="font-display text-xl font-semibold tracking-tight">Assinatura ativa</h2>
            <p className="mt-2 text-sm">Plano: {PLAN_LABELS[entitlement.plan] ?? entitlement.plan}</p>
            {entitlement.expires_at && (
              <p className="mt-1 text-xs text-muted-foreground">
                Válida até {new Date(entitlement.expires_at).toLocaleDateString('pt-BR')}
              </p>
            )}
          </section>
        )}

        {user && !entitlement && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold tracking-tight">Escolha seu plano</h2>

            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(PLAN_LABELS).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={plan === value ? 'default' : 'outline'}
                  aria-pressed={plan === value}
                  onClick={() => setPlan(value)}>
                  {label}
                </Button>
              ))}
            </div>

            <div className="mt-4">
              <ButtonWithLoader variant="primary" isLoading={isSubmitting} onClick={handleSubscribe}>
                Assinar
              </ButtonWithLoader>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              {billingProvider === 'stripe'
                ? 'Você será redirecionado ao ambiente seguro de pagamento do Stripe. O acesso é liberado após a confirmação do pagamento.'
                : 'O gateway de pagamento está em integração. Nesta instalação a assinatura é ativada imediatamente, sem cobrança, para testes.'}
            </p>
          </section>
        )}
      </div>
    </DefaultLayout>
  );
}

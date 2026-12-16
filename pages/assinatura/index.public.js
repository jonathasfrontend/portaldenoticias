import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, ButtonWithLoader, DefaultLayout, Flash, Heading, Link, Text } from '@/TabNewsUI';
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

  return (
    <DefaultLayout metadata={{ title: 'Assinatura' }}>
      <Box sx={{ width: '100%', maxWidth: '640px', marginX: 'auto' }}>
        <Heading as="h1" sx={{ mb: 2 }}>
          Assinatura
        </Heading>
        <Text as="p" sx={{ mb: 4, color: 'fg.muted' }}>
          Assine para ler as análises completas do portal e apoiar o jornalismo independente.
        </Text>

        {flash && (
          <Flash variant={flash.variant} sx={{ mb: 3 }}>
            {flash.text}
          </Flash>
        )}

        {!isUserLoading && !user && (
          <Flash variant="warning">
            Faça <Link href="/login?redirect=/assinatura">login</Link> para assinar.
          </Flash>
        )}

        {user && entitlement && (
          <Box
            sx={{
              p: 4,
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'success.emphasis',
              borderRadius: '6px',
              mb: 3,
            }}>
            <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
              Assinatura ativa
            </Heading>
            <Text as="p">Plano: {PLAN_LABELS[entitlement.plan] ?? entitlement.plan}</Text>
            {entitlement.expires_at && (
              <Text as="p" sx={{ fontSize: 0, color: 'fg.muted' }}>
                Válida até {new Date(entitlement.expires_at).toLocaleDateString('pt-BR')}
              </Text>
            )}
          </Box>
        )}

        {user && !entitlement && (
          <Box
            sx={{
              p: 4,
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'border.default',
              borderRadius: '6px',
            }}>
            <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
              Escolha seu plano
            </Heading>

            <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
              {Object.entries(PLAN_LABELS).map(([value, label]) => (
                <Button
                  key={value}
                  variant={plan === value ? 'primary' : 'default'}
                  aria-pressed={plan === value}
                  onClick={() => setPlan(value)}>
                  {label}
                </Button>
              ))}
            </Box>

            <ButtonWithLoader variant="primary" isLoading={isSubmitting} onClick={handleSubscribe}>
              Assinar
            </ButtonWithLoader>

            <Text as="p" sx={{ mt: 3, fontSize: 0, color: 'fg.muted' }}>
              {billingProvider === 'stripe'
                ? 'Você será redirecionado ao ambiente seguro de pagamento do Stripe. O acesso é liberado após a confirmação do pagamento.'
                : 'O gateway de pagamento está em integração. Nesta instalação a assinatura é ativada imediatamente, sem cobrança, para testes.'}
            </Text>
          </Box>
        )}
      </Box>
    </DefaultLayout>
  );
}

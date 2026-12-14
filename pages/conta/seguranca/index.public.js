import { FormField } from '@tabnews/ui';
import { useRouter } from 'next/router';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';

import { Box, Button, ButtonWithLoader, DefaultLayout, Flash, Heading, Text } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

const totpEndpoint = '/api/v1/users/me/totp';
const connectionErrorMessage = 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.';

// Endpoints (Task 14): GET status → { enabled, recovery_codes_remaining };
// POST setup { password } → { secret, uri }; POST enable { code } →
// { recovery_codes, enabled_at }; POST disable { password, code } → { disabled }.
// fetch direto + estado local: o wrapper global do SWR tem outro formato de
// resposta e a tela precisa de controle fino das etapas.
async function requestJson(url, body) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const responseBody = await response.json();

  return { status: response.status, body: responseBody };
}

export default function Seguranca() {
  const { user, isLoading } = useUser();
  const router = useRouter();

  // fases: loading → disabled (ativação) → qr → recovery → enabled (desativação)
  const [phase, setPhase] = useState('loading');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState(null); // { secret, uri }
  const [qrCodeUrl, setQrCodeUrl] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState([]);

  useEffect(() => {
    if (!isLoading && !user?.id) {
      router.replace('/login?redirect=/conta/seguranca');
    }
  }, [isLoading, user, router]);

  const loadStatus = useCallback(async () => {
    try {
      const { status: responseStatus, body: responseBody } = await requestJson(totpEndpoint);

      if (responseStatus !== 200) {
        setError(createErrorMessage(responseBody));
        setPhase('disabled');
        return;
      }

      setStatus(responseBody);
      setPhase(responseBody.enabled ? 'enabled' : 'disabled');
    } catch {
      setError(connectionErrorMessage);
      setPhase('disabled');
    }
  }, []);

  useEffect(() => {
    if (isLoading || !user?.id) return;

    loadStatus();
  }, [isLoading, user, loadStatus]);

  useEffect(() => {
    if (phase !== 'qr' || !setup?.uri) return;

    let cancelled = false;

    QRCode.toDataURL(setup.uri)
      .then((dataUrl) => {
        if (!cancelled) setQrCodeUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrCodeUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [phase, setup]);

  if (isLoading) {
    return (
      <DefaultLayout metadata={{ title: 'Segurança', canonical: '/conta/seguranca' }}>
        <Heading>Carregando...</Heading>
      </DefaultLayout>
    );
  }

  if (!user?.id) {
    return null;
  }

  async function copyToClipboard(text, successMessage) {
    setNotice(null);

    try {
      await navigator.clipboard.writeText(text);
      setNotice({ variant: 'success', text: successMessage });
    } catch {
      setNotice({ variant: 'danger', text: 'Não foi possível copiar automaticamente.' });
    }
  }

  function limparCampos() {
    setPassword('');
    setCode('');
  }

  async function handleSetup(event) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const { status: responseStatus, body: responseBody } = await requestJson(`${totpEndpoint}/setup`, {
        password,
      });

      if (responseStatus !== 200) {
        setError(createErrorMessage(responseBody));
        return;
      }

      setSetup(responseBody);
      setQrCodeUrl(null);
      setCode('');
      setPhase('qr');
    } catch {
      setError(connectionErrorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEnable(event) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const { status: responseStatus, body: responseBody } = await requestJson(`${totpEndpoint}/enable`, {
        code: code.trim(),
      });

      if (responseStatus !== 200) {
        setError(createErrorMessage(responseBody));
        return;
      }

      setRecoveryCodes(responseBody.recovery_codes ?? []);
      limparCampos();
      setPhase('recovery');
    } catch {
      setError(connectionErrorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDisable(event) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const { status: responseStatus, body: responseBody } = await requestJson(`${totpEndpoint}/disable`, {
        password,
        code: code.trim(),
      });

      if (responseStatus !== 200) {
        setError(createErrorMessage(responseBody));
        return;
      }

      limparCampos();
      setNotice({ variant: 'success', text: 'Autenticação em dois fatores desativada.' });
      await loadStatus();
    } catch {
      setError(connectionErrorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDismissRecoveryCodes() {
    setRecoveryCodes([]);
    setSetup(null);
    setNotice(null);
    await loadStatus();
  }

  const metadata = { title: 'Segurança', canonical: '/conta/seguranca' };

  return (
    <DefaultLayout containerWidth="small" metadata={metadata}>
      <Heading as="h1" sx={{ mb: 3 }}>
        Segurança
      </Heading>

      {error && (
        <Flash variant="danger" sx={{ mb: 3 }}>
          {error}
        </Flash>
      )}

      {notice && (
        <Flash variant={notice.variant} sx={{ mb: 3 }} aria-live="polite">
          {notice.text}
        </Flash>
      )}

      {phase === 'disabled' && (
        <Box as="form" sx={{ width: '100%' }} onSubmit={handleSetup}>
          <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
            Autenticação em dois fatores
          </Heading>
          <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
            Adicione uma segunda camada de proteção à sua conta: após digitar sua senha, você confirma um código gerado
            pelo seu aplicativo autenticador.
          </Text>

          <FormField
            label="Senha"
            name="senha"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
          />

          <ButtonWithLoader
            variant="primary"
            size="large"
            type="submit"
            sx={{ width: '100%', mt: 3 }}
            aria-label="Ativar autenticação em dois fatores"
            isLoading={isSubmitting}>
            Ativar autenticação em dois fatores
          </ButtonWithLoader>
        </Box>
      )}

      {phase === 'qr' && (
        <Box as="form" sx={{ width: '100%' }} onSubmit={handleEnable}>
          <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
            Escaneie o QR Code
          </Heading>
          <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
            No seu aplicativo autenticador (Google Authenticator, Aegis, 1Password, etc.), escolha adicionar uma conta e
            escaneie o código abaixo. Se preferir, digite a chave manualmente.
          </Text>

          {qrCodeUrl ? (
            <Box
              as="img"
              src={qrCodeUrl}
              alt="QR Code do autenticador"
              sx={{ display: 'block', mx: 'auto', mb: 3, p: 2, bg: 'canvas.default', borderRadius: '6px' }}
            />
          ) : (
            <Box sx={{ display: 'block', mx: 'auto', mb: 3, textAlign: 'center', color: 'fg.muted' }}>
              Gerando QR Code...
            </Box>
          )}

          <Box sx={{ mb: 3 }}>
            <Text sx={{ display: 'block', mb: 1, fontSize: 1 }}>Chave de configuração manual:</Text>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                flexWrap: 'wrap',
              }}>
              <Text as="code" sx={{ fontFamily: 'mono', fontSize: 1, wordBreak: 'break-all' }}>
                {setup?.secret}
              </Text>
              <Button
                type="button"
                variant="invisible"
                size="small"
                onClick={() => copyToClipboard(setup?.secret ?? '', 'Chave copiada.')}>
                Copiar segredo
              </Button>
            </Box>
          </Box>

          <FormField
            label="Código de 6 dígitos"
            name="codigo"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            placeholder="123456"
            caption="Digite o código atual mostrado pelo aplicativo autenticador."
            autoFocus
          />

          <ButtonWithLoader
            variant="primary"
            size="large"
            type="submit"
            sx={{ width: '100%', mt: 3 }}
            aria-label="Confirmar ativação"
            isLoading={isSubmitting}>
            Confirmar ativação
          </ButtonWithLoader>
        </Box>
      )}

      {phase === 'recovery' && (
        <Box sx={{ width: '100%' }}>
          <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
            Autenticação em dois fatores ativada!
          </Heading>
          <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
            Guarde estes códigos de recuperação em um lugar seguro. Cada código pode ser usado uma única vez para
            acessar sua conta se você perder o autenticador.
          </Text>

          <Box
            as="ul"
            sx={{
              p: 3,
              mb: 3,
              listStyle: 'none',
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'border.default',
              borderRadius: '6px',
              display: 'grid',
              gap: 2,
            }}>
            {recoveryCodes.map((recoveryCode) => (
              <Text key={recoveryCode} as="li" sx={{ fontFamily: 'mono', fontSize: 2, textAlign: 'center' }}>
                {recoveryCode}
              </Text>
            ))}
          </Box>

          <Flash variant="warning" sx={{ mb: 3 }}>
            Estes códigos não serão exibidos novamente.
          </Flash>

          <Box sx={{ display: 'grid', gap: 2 }}>
            <Button
              type="button"
              variant="primary"
              onClick={() => copyToClipboard(recoveryCodes.join('\n'), 'Códigos copiados.')}>
              Copiar códigos
            </Button>

            <Button type="button" variant="invisible" onClick={handleDismissRecoveryCodes}>
              Já salvei os códigos
            </Button>
          </Box>
        </Box>
      )}

      {phase === 'enabled' && (
        <Box sx={{ width: '100%' }}>
          <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
            Autenticação em dois fatores está ativa
          </Heading>
          <Box aria-live="polite" sx={{ mb: 3 }}>
            <Text>
              {status?.recovery_codes_remaining === 1
                ? '1 código de recuperação restante'
                : `${status?.recovery_codes_remaining ?? 0} códigos de recuperação restantes`}
            </Text>
          </Box>

          <Box
            as="form"
            onSubmit={handleDisable}
            sx={{
              display: 'grid',
              gap: 3,
              p: 4,
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'border.danger',
              borderRadius: '6px',
            }}>
            <Text as="p" sx={{ color: 'fg.muted' }}>
              Para desativar, confirme sua senha e um código de verificação (do autenticador ou de recuperação).
            </Text>

            <FormField
              label="Senha"
              name="senha"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
            />

            <FormField
              label="Código de verificação"
              name="codigo"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="text"
              maxLength={9}
              autoComplete="one-time-code"
              placeholder="123456 ou XXXX-XXXX"
            />

            <ButtonWithLoader
              variant="danger"
              type="submit"
              aria-label="Desativar autenticação em dois fatores"
              isLoading={isSubmitting}>
              Desativar autenticação em dois fatores
            </ButtonWithLoader>
          </Box>
        </Box>
      )}
    </DefaultLayout>
  );
}

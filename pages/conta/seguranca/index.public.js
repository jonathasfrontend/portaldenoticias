import { useRouter } from 'next/router';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';

import { ButtonWithLoader, DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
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
        <h1 className="font-display text-3xl font-semibold tracking-tight">Carregando...</h1>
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
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Segurança</h1>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {notice && (
          <Alert variant={notice.variant === 'danger' ? 'destructive' : 'default'} aria-live="polite">
            <AlertDescription>{notice.text}</AlertDescription>
          </Alert>
        )}

        {phase === 'disabled' && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <form className="w-full space-y-4" onSubmit={handleSetup}>
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold tracking-tight">Autenticação em dois fatores</h2>
                <p className="text-sm text-muted-foreground">
                  Adicione uma segunda camada de proteção à sua conta: após digitar sua senha, você confirma um código
                  gerado pelo seu aplicativo autenticador.
                </p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="senha">Senha</Label>
                <Input
                  id="senha"
                  name="senha"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoFocus
                />
              </div>

              <ButtonWithLoader
                variant="primary"
                size="large"
                type="submit"
                className="mt-2 w-full"
                aria-label="Ativar autenticação em dois fatores"
                isLoading={isSubmitting}>
                Ativar autenticação em dois fatores
              </ButtonWithLoader>
            </form>
          </section>
        )}

        {phase === 'qr' && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <form className="w-full space-y-4" onSubmit={handleEnable}>
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold tracking-tight">Escaneie o QR Code</h2>
                <p className="text-sm text-muted-foreground">
                  No seu aplicativo autenticador (Google Authenticator, Aegis, 1Password, etc.), escolha adicionar uma
                  conta e escaneie o código abaixo. Se preferir, digite a chave manualmente.
                </p>
              </div>

              {qrCodeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- QR code gerado localmente como data URL.
                <img
                  src={qrCodeUrl}
                  alt="QR Code do autenticador"
                  className="mx-auto block rounded-md border border-border bg-white p-2"
                />
              ) : (
                <p className="text-center text-sm text-muted-foreground">Gerando QR Code...</p>
              )}

              <div className="space-y-2">
                <p className="text-sm font-medium">Chave de configuração manual:</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="break-all rounded bg-muted px-2 py-1 font-mono text-sm">{setup?.secret}</code>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(setup?.secret ?? '', 'Chave copiada.')}>
                    Copiar segredo
                  </Button>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="codigo">Código de 6 dígitos</Label>
                <Input
                  id="codigo"
                  name="codigo"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  placeholder="123456"
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  Digite o código atual mostrado pelo aplicativo autenticador.
                </p>
              </div>

              <ButtonWithLoader
                variant="primary"
                size="large"
                type="submit"
                className="mt-2 w-full"
                aria-label="Confirmar ativação"
                isLoading={isSubmitting}>
                Confirmar ativação
              </ButtonWithLoader>
            </form>
          </section>
        )}

        {phase === 'recovery' && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="w-full space-y-4">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Autenticação em dois fatores ativada!
                </h2>
                <p className="text-sm text-muted-foreground">
                  Guarde estes códigos de recuperação em um lugar seguro. Cada código pode ser usado uma única vez para
                  acessar sua conta se você perder o autenticador.
                </p>
              </div>

              <ul className="grid gap-2 rounded-xl border border-border bg-muted/30 p-4">
                {recoveryCodes.map((recoveryCode) => (
                  <li key={recoveryCode} className="text-center font-mono text-base">
                    {recoveryCode}
                  </li>
                ))}
              </ul>

              <Alert>
                <AlertDescription>Estes códigos não serão exibidos novamente.</AlertDescription>
              </Alert>

              <div className="grid gap-2">
                <Button
                  type="button"
                  variant="default"
                  onClick={() => copyToClipboard(recoveryCodes.join('\n'), 'Códigos copiados.')}>
                  Copiar códigos
                </Button>

                <Button type="button" variant="ghost" onClick={handleDismissRecoveryCodes}>
                  Já salvei os códigos
                </Button>
              </div>
            </div>
          </section>
        )}

        {phase === 'enabled' && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="w-full space-y-4">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Autenticação em dois fatores está ativa
                </h2>
                <div aria-live="polite">
                  <p className="text-sm text-muted-foreground">
                    {status?.recovery_codes_remaining === 1
                      ? '1 código de recuperação restante'
                      : `${status?.recovery_codes_remaining ?? 0} códigos de recuperação restantes`}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleDisable}
                className="grid gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
                <p className="text-sm text-muted-foreground">
                  Para desativar, confirme sua senha e um código de verificação (do autenticador ou de recuperação).
                </p>

                <div className="grid gap-2">
                  <Label htmlFor="senha">Senha</Label>
                  <Input
                    id="senha"
                    name="senha"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoFocus
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="codigo">Código de verificação</Label>
                  <Input
                    id="codigo"
                    name="codigo"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    inputMode="text"
                    maxLength={9}
                    autoComplete="one-time-code"
                    placeholder="123456 ou XXXX-XXXX"
                  />
                </div>

                <ButtonWithLoader
                  variant="danger"
                  type="submit"
                  aria-label="Desativar autenticação em dois fatores"
                  isLoading={isSubmitting}>
                  Desativar autenticação em dois fatores
                </ButtonWithLoader>
              </form>
            </div>
          </section>
        )}
      </div>
    </DefaultLayout>
  );
}

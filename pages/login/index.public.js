import { email, password, useForm } from '@tabnews/forms';
import { tryParseUrl } from '@tabnews/helpers';
import { FormField } from '@tabnews/ui';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { ButtonWithLoader, DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Input } from '@/ui/input';
import { createErrorMessage, useUser } from 'pages/interface';

const formConfig = {
  email,
  password,
  globalMessage: '',
  loading: false,
};

export default function Login() {
  const { user } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!router.isReady || !user?.id) return;

    const url = tryParseUrl(router.query.redirect);

    if (url.origin === location?.origin) {
      router.replace(url.pathname);
    } else {
      router.replace('/');
    }
  }, [user, router]);

  return (
    <DefaultLayout containerWidth="small" metadata={{ title: 'Login', canonical: '/login' }}>
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-6 font-display text-3xl font-semibold tracking-tight">Login</h1>
        <LoginForm />
      </div>
    </DefaultLayout>
  );
}

function LoginForm() {
  const { fetchUser } = useUser();
  const { getFieldProps, handleSubmit, state, updateState } = useForm(formConfig);
  const globalErrorMessage = state.globalMessage.error;

  // Estado fora do useForm: o campo só aparece quando o servidor exige 2FA e
  // aceita TOTP (6 dígitos) ou código de recuperação (XXXX-XXXX).
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState('');

  async function onSubmit(data) {
    updateState({
      globalMessage: { error: null },
      loading: { value: true },
    });

    const { email, password } = data;

    const body = { email, password };

    if (needsCode && code.trim() !== '') {
      body.code = code.trim();
    }

    try {
      const response = await fetch(`/api/v1/sessions`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      const responseBody = await response.json();

      if (response.status === 201) {
        fetchUser();
        return;
      }

      if (response.status === 400) {
        const key = ['email', 'password'].includes(responseBody.key) ? responseBody.key : 'globalMessage';

        updateState({
          [key]: { error: createErrorMessage(responseBody) },
          loading: { value: false },
        });
        return;
      }

      if (
        response.status === 401 &&
        (responseBody.error_location_code?.endsWith('TOTP_CODE_REQUIRED') ||
          responseBody.error_location_code?.endsWith('TOTP_CODE_INVALID'))
      ) {
        setNeedsCode(true);
        updateState({
          globalMessage: { error: createErrorMessage(responseBody) },
          loading: { value: false },
        });
        return;
      }

      updateState({
        globalMessage: { error: createErrorMessage(responseBody) },
        loading: { value: false },
      });
    } catch (error) {
      updateState({
        globalMessage: { error: 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.' },
        loading: { value: false },
      });
    }
  }

  return (
    <form className="w-full space-y-4" onSubmit={handleSubmit(onSubmit)}>
      <FormField {...getFieldProps('email')} />
      <FormField {...getFieldProps('password')} />

      {needsCode && (
        <div className="grid gap-2">
          <label htmlFor="code" className="text-sm font-medium leading-none">
            Código de verificação
          </label>
          <Input
            id="code"
            name="code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            maxLength={9}
            inputMode="text"
            autoComplete="one-time-code"
            placeholder="123456 ou XXXX-XXXX"
          />
        </div>
      )}

      {globalErrorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{globalErrorMessage}</AlertDescription>
        </Alert>
      )}

      <ButtonWithLoader
        variant="primary"
        size="large"
        type="submit"
        className="mt-2 w-full"
        aria-label="Login"
        isLoading={state.loading.value}>
        Login
      </ButtonWithLoader>

      <div className="mt-6 flex flex-col gap-2 text-center text-sm text-muted-foreground">
        <p>
          Novo no TabNews?{' '}
          <Link href="/cadastro" className="font-medium text-primary-strong underline underline-offset-4">
            Crie sua conta aqui.
          </Link>
        </p>
        <p>
          Esqueceu sua senha?{' '}
          <Link href="/cadastro/recuperar" className="font-medium text-primary-strong underline underline-offset-4">
            Clique aqui.
          </Link>
        </p>
      </div>
    </form>
  );
}

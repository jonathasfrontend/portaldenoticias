import { email, password, useForm, username } from '@tabnews/forms';
import { FormField, Text } from '@tabnews/ui';
import { useRouter } from 'next/router';

import { ButtonWithLoader, DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { createErrorMessage } from 'pages/interface';

const formConfig = {
  username,
  email,
  password,
  termsAccepted: { checked: false },
  globalMessage: '',
  loading: false,
};

export default function Register() {
  return (
    <DefaultLayout containerWidth="small" metadata={{ title: 'Cadastro' }}>
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-6 font-display text-3xl font-semibold tracking-tight">Cadastro</h1>
        <SignUpForm />
      </div>
    </DefaultLayout>
  );
}

function SignUpForm() {
  const router = useRouter();
  const { getFieldProps, handleSubmit, state, updateState } = useForm(formConfig);
  const globalErrorMessage = state.globalMessage.error;

  async function onSubmit(data) {
    updateState({
      globalMessage: { error: null },
      loading: { value: true },
    });

    const { username, email, password } = data;

    try {
      const response = await fetch(`/api/v1/users`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: username,
          email: email,
          password: password,
        }),
      });

      const responseBody = await response.json();

      if (response.status === 201) {
        localStorage.setItem('registrationEmail', email);
        router.push('/cadastro/confirmar');
        return;
      }

      if (response.status === 400) {
        const key = ['username', 'email', 'password'].includes(responseBody.key) ? responseBody.key : 'globalMessage';

        updateState({
          [key]: { error: createErrorMessage(responseBody) },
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
      <FormField {...getFieldProps('username')} name="name" autoComplete="off" />
      <FormField {...getFieldProps('email')} autoComplete="username" />
      <FormField {...getFieldProps('password')} autoComplete="new-password" />
      <FormField
        {...getFieldProps('termsAccepted')}
        label={
          <Text fontSize="1">
            Li e estou de acordo com os
            <Link href="/termos-de-uso" className="font-medium text-primary-strong underline underline-offset-4">
              {' '}
              Termos de Uso.
            </Link>
          </Text>
        }
      />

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
        aria-label="Criar cadastro"
        disabled={!state.termsAccepted.checked}
        isLoading={state.loading.value}>
        Criar cadastro
      </ButtonWithLoader>
    </form>
  );
}

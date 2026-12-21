import { passwordConfirmable, passwordConfirmation, useForm } from '@tabnews/forms';
import { FormField } from '@tabnews/ui';
import { useRouter } from 'next/router';

import { ButtonWithLoader, DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { createErrorMessage } from 'pages/interface';

const formConfig = {
  passwordConfirmable,
  passwordConfirmation,
  globalMessage: '',
  loading: false,
};

export default function RecoverPassword() {
  return (
    <DefaultLayout containerWidth="small" metadata={{ title: 'Recuperação de Senha' }}>
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-6 font-display text-3xl font-semibold tracking-tight">Defina uma nova senha</h1>
        <RecoverPasswordForm />
      </div>
    </DefaultLayout>
  );
}

function RecoverPasswordForm() {
  const router = useRouter();
  const { token } = router.query;
  const { getFieldProps, handleSubmit, state, updateState } = useForm(formConfig);
  const globalErrorMessage = state.globalMessage.error;

  async function onSubmit(data) {
    updateState({
      globalMessage: { error: null },
      loading: { value: true },
    });

    const password = data.passwordConfirmable;

    try {
      const response = await fetch(`/api/v1/recovery`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token_id: token,
          password,
        }),
      });

      const responseBody = await response.json();

      if (response.status === 200) {
        router.push('/cadastro/recuperar/sucesso');
        return;
      }

      if (response.status === 400) {
        const key = responseBody.key === 'password' ? 'passwordConfirmable' : 'globalMessage';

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
      <FormField {...getFieldProps('passwordConfirmable')} />
      <FormField {...getFieldProps('passwordConfirmation')} />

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
        aria-label="Alterar senha"
        isLoading={state.loading.value}>
        Alterar senha
      </ButtonWithLoader>
    </form>
  );
}

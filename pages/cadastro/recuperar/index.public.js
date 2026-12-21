import { useEffect, useRef, useState } from 'react';

import { ButtonWithLoader, DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { createErrorMessage, useUser } from 'pages/interface';

export default function RecoverPassword() {
  return (
    <DefaultLayout containerWidth="small" metadata={{ title: 'Recuperação de senha' }}>
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="mb-6 font-display text-3xl font-semibold tracking-tight">Recuperação de senha</h1>
        <RecoverPasswordForm />
      </div>
    </DefaultLayout>
  );
}

function RecoverPasswordForm() {
  const { user, isLoading: userIsLoading } = useUser();

  const userInputRef = useRef('');

  useEffect(() => {
    if (user && !userIsLoading) {
      userInputRef.current.value = user.email;
    }
  }, [user, userIsLoading]);

  const [globalMessageObject, setGlobalMessageObject] = useState(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [errorObject, setErrorObject] = useState(undefined);

  function clearErrors() {
    setErrorObject(undefined);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    let email;
    let username;
    const userInput = userInputRef.current.value;

    if (!userInput) {
      setErrorObject({
        key: 'userInput',
        message: 'Campo obrigatório',
      });
      return;
    }

    if (userInput.includes('@')) {
      email = userInput;
    } else {
      username = userInput;
    }
    setIsLoading(true);
    setErrorObject(undefined);

    try {
      const response = await fetch(`/api/v1/recovery`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          username,
        }),
      });

      setGlobalMessageObject(undefined);
      const responseBody = await response.json();

      if (response.status === 201) {
        const message =
          userInput === user?.email || username
            ? `Um e-mail será enviado para "${userInput}" com um link para definir uma nova senha.`
            : `Caso o e-mail "${userInput}" esteja cadastrado, um link será enviado para definir uma nova senha.`;

        setGlobalMessageObject({
          message: message,
          type: 'success',
        });
        setIsLoading(false);
        return;
      }

      if (response.status === 400) {
        setErrorObject(responseBody);
        setIsLoading(false);
        return;
      }

      if (response.status >= 401) {
        setGlobalMessageObject({ type: 'danger', message: createErrorMessage(responseBody) });
        setIsLoading(false);
        return;
      }
    } catch (error) {
      setGlobalMessageObject({
        type: 'danger',
        message: 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.',
      });
      setIsLoading(false);
    }
  }

  const showUsernameMode = user?.features.includes('create:recovery_token:username');
  const label = showUsernameMode
    ? 'Digite seu e-mail ou o nome de usuário da pessoa que deseja ajudar'
    : 'Digite seu e-mail';
  const ariaLabel = showUsernameMode ? 'Digite seu e-mail ou o nome de usuário de outra pessoa' : 'Seu e-mail';
  const hasError = showUsernameMode
    ? ['userInput', 'email', 'username'].includes(errorObject?.key)
    : ['userInput', 'email'].includes(errorObject?.key);

  return (
    <form className="w-full space-y-4" onSubmit={handleSubmit}>
      {globalMessageObject && (
        <Alert variant={globalMessageObject.type === 'danger' ? 'destructive' : 'default'}>
          <AlertDescription>{globalMessageObject.message}</AlertDescription>
        </Alert>
      )}

      {showUsernameMode && (
        <Alert>
          <AlertDescription>
            Você pode ajudar outra pessoa a recuperar sua senha, é só digitar o nome de usuário dela.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2">
        <Label htmlFor="userInput">{label}</Label>
        <Input
          id="userInput"
          ref={userInputRef}
          onChange={clearErrors}
          name="userInput"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={ariaLabel}
          aria-invalid={hasError ? 'true' : undefined}
          aria-describedby={hasError ? 'userInput-error' : undefined}
        />

        {hasError && (
          <p id="userInput-error" className="text-sm text-destructive">
            {errorObject.message}
          </p>
        )}

        {showUsernameMode && errorObject?.type === 'string.alphanum' && (
          <p className="text-xs text-muted-foreground">
            Dica: use somente letras e números, por exemplo: nomeSobrenome4{' '}
          </p>
        )}

        {!showUsernameMode && errorObject?.key === 'username' && (
          <p className="text-sm text-destructive">Insira um endereço de email válido.</p>
        )}
      </div>

      <ButtonWithLoader
        variant="primary"
        size="large"
        type="submit"
        className="mt-2 w-full"
        aria-label="Recuperar"
        isLoading={isLoading}>
        Recuperar
      </ButtonWithLoader>
    </form>
  );
}

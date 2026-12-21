import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';

import { ButtonWithLoader, CharacterCount, DefaultLayout, Editor, Link, useConfirm } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
// native checkbox used for ref.checked compatibility
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { createErrorMessage, suggestEmail, useUser } from 'pages/interface';

export default function EditProfile() {
  return (
    <DefaultLayout containerWidth="medium" metadata={{ title: 'Editar Perfil' }}>
      <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Editar Perfil</h1>
      <EditProfileForm />
    </DefaultLayout>
  );
}

const DESCRIPTION_MAX_LENGTH = 5_000;

function EditProfileForm() {
  const router = useRouter();
  const confirm = useConfirm();

  const { user, fetchUser, isLoading: userIsLoading } = useUser();

  const usernameRef = useRef();
  const emailRef = useRef();
  const notificationsRef = useRef();

  const [globalMessageObject, setGlobalMessageObject] = useState(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [errorObject, setErrorObject] = useState(undefined);
  const [emailDisabled, setEmailDisabled] = useState(false);
  const [description, setDescription] = useState(user?.description || '');
  const [showUsernameCaption, setShowUsernameCaption] = useState(false);

  useEffect(() => {
    if (router && !user && !userIsLoading) {
      router.push(`/login?redirect=${router.asPath}`);
    }

    if (user && !userIsLoading && !usernameRef.current.value) {
      setDescription(user.description);
      usernameRef.current.value = user.username;
      emailRef.current.value = user.email;
      notificationsRef.current.checked = user.notifications;
    }
  }, [user, router, userIsLoading]);

  function clearMessages() {
    setErrorObject(undefined);
    setGlobalMessageObject(undefined);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const username = usernameRef.current.value;
    const email = emailRef.current.value;
    const notifications = notificationsRef.current.checked;

    setIsLoading(true);
    setErrorObject(undefined);

    const payload = {};

    if (user.username !== username) {
      const confirmChangeUsername =
        user.username.toLowerCase() === username.toLowerCase() ||
        (await confirm({
          title: `Você realmente deseja alterar seu nome de usuário?`,
          content: `Isso irá quebrar todas as URLs das suas publicações e comentários.`,
          cancelButtonContent: 'Cancelar',
          confirmButtonContent: 'Sim',
        }));

      if (!confirmChangeUsername) {
        setIsLoading(false);
        return;
      }

      payload.username = username;
    }

    if (user.email !== email) {
      const suggestedEmail = suggestEmail(email);

      if (suggestedEmail) {
        setErrorObject({
          suggestion: suggestedEmail,
          key: 'email',
          type: 'typo',
        });

        setIsLoading(false);
        return;
      }

      payload.email = email;
    }

    if (user.description !== description) {
      payload.description = description;
    }

    if (user.notifications !== notifications) {
      payload.notifications = notifications;
    }

    if (Object.keys(payload).length === 0) {
      setGlobalMessageObject({
        type: 'warning',
        text: 'Nenhuma configuração foi alterada',
      });
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch(`/api/v1/users/${user.username}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const responseBody = await response.json();

      if (response.status === 200) {
        await fetchUser();

        if (user.email !== email) {
          const hasSavedModifications = Object.keys(payload).length > 1;
          const text = hasSavedModifications
            ? `Alterações salvas. O email será alterado apenas após a confirmação pelo link enviado para "${email}", caso o email esteja disponível.`
            : `Alteração pendente. Um email de confirmação será enviado para "${email}", caso o email esteja disponível.`;
          setGlobalMessageObject({ text, type: 'warning' });
          setEmailDisabled(true);
        } else {
          setGlobalMessageObject({
            type: 'success',
            text: 'Salvo com sucesso!',
          });
        }

        setIsLoading(false);
        return;
      }

      if (response.status === 400) {
        setErrorObject(responseBody);
        setIsLoading(false);
        return;
      }

      if (response.status >= 403) {
        setGlobalMessageObject({
          type: 'danger',
          text: createErrorMessage(responseBody),
        });
        setIsLoading(false);
        return;
      }
    } catch (error) {
      setGlobalMessageObject({
        type: 'danger',
        text: 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.',
      });
      setIsLoading(false);
    }
  }

  return (
    <form className="w-full" onSubmit={handleSubmit} onChange={clearMessages}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-2">
          <Label htmlFor="username">Nome de usuário *</Label>
          <Input
            ref={usernameRef}
            name="username"
            id="username"
            size="large"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Seu nome de usuário"
            onChange={() => setShowUsernameCaption(true)}
          />
          {showUsernameCaption && (
            <p className="text-xs text-muted-foreground">
              Alterar o nome de usuário pode quebrar todas as URLs das suas publicações e comentários.
            </p>
          )}

          {errorObject?.key === 'username' && errorObject?.type === 'string.alphanum' && (
            <p className="text-sm text-destructive">
              Nome de usuário deve conter apenas letras e números, por exemplo: &quot;nomeSobrenome4&quot;.
            </p>
          )}

          {errorObject?.key === 'username' && errorObject?.type !== 'string.alphanum' && (
            <p className="text-sm text-destructive">{errorObject.message}</p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="email">Email *</Label>
          <Input
            ref={emailRef}
            name="email"
            id="email"
            disabled={emailDisabled}
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Seu email"
          />
          {errorObject?.key === 'email' && errorObject.type !== 'typo' && (
            <p className="text-sm text-destructive">{errorObject.message}</p>
          )}
          {errorObject?.key === 'email' && errorObject.type === 'typo' && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <span>Você quis dizer:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto p-1 text-primary"
                onClick={(event) => {
                  event.preventDefault();
                  clearMessages();
                  emailRef.current.value = errorObject.suggestion;
                }}>
                {errorObject.suggestion.split('@')[0]}@<u>{errorObject.suggestion.split('@')[1]}</u>
              </Button>
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="description">Descrição</Label>
          <Editor
            onChange={(value) => {
              clearMessages();
              setDescription(value);
            }}
            value={description}
            isInvalid={errorObject?.key === 'description' || description.length > DESCRIPTION_MAX_LENGTH}
            clobberPrefix={`${user?.username}-content-`}
          />

          <div className="flex w-full">
            {errorObject?.key === 'description' && errorObject.type === 'string.max' && (
              <p className="text-sm text-destructive">{errorObject.message}</p>
            )}
            <CharacterCount maxLength={DESCRIPTION_MAX_LENGTH} value={description} />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="notifications"
            ref={notificationsRef}
            name="notifications"
            aria-label="Você deseja receber notificações?"
            className="h-4 w-4 rounded border-input"
          />
          <Label htmlFor="notifications">Receber notificações por email</Label>
          {errorObject?.key === 'notifications' && <p className="text-sm text-destructive">{errorObject.message}</p>}
        </div>

        <div className="grid gap-1">
          <Label htmlFor="password">Senha</Label>
          <Link href="/cadastro/recuperar" className="text-sm text-primary underline underline-offset-2">
            Utilize o fluxo de recuperação de senha →
          </Link>
        </div>

        <p className="text-sm text-muted-foreground">Os campos marcados com um asterisco (*) são obrigatórios.</p>

        {globalMessageObject && (
          <Alert variant={globalMessageObject.type === 'danger' ? 'destructive' : 'default'}>
            <AlertDescription>{globalMessageObject.text}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-2">
          <span className="sr-only">Salvar</span>
          <ButtonWithLoader
            variant="primary"
            size="large"
            type="submit"
            className="w-full"
            aria-label="Salvar"
            isLoading={isLoading}>
            Salvar
          </ButtonWithLoader>
        </div>
      </div>
    </form>
  );
}

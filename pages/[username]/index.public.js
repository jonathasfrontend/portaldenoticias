import { getStaticPropsRevalidate } from 'next-swr';
import { useState } from 'react';
import useSWR from 'swr';

import {
  ButtonWithLoader,
  CharacterCount,
  DefaultLayout,
  Editor,
  FollowButton,
  PastTime,
  TabCashCount,
  TabCoinCount,
  useConfirm,
  UserHeader,
  Viewer,
} from '@/TabNewsUI';
import { CircleSlashIcon, GearIcon, KebabHorizontalIcon } from '@/TabNewsUI/icons';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/dropdown-menu';
import { Label } from '@/ui/label';
import { NotFoundError } from 'errors';
import authorization from 'models/authorization.js';
import content from 'models/content.js';
import user from 'models/user.js';
import validator from 'models/validator.js';
import { createErrorMessage, useUser } from 'pages/interface';

export default function Page({ userFound: userFoundFallback }) {
  const {
    data: { body: userFound },
    mutate: userFoundMutate,
  } = useSWR(`/api/v1/users/${userFoundFallback.username}`, {
    fallbackData: { body: userFoundFallback },
    revalidateOnMount: false,
  });

  function onUpdate(updatedUser) {
    userFoundMutate({ body: updatedUser }, { revalidate: false });
  }

  return (
    <DefaultLayout metadata={{ title: `${userFound.username}` }}>
      <UserProfile key={userFound.id} userFound={userFound} onUpdate={onUpdate} />
    </DefaultLayout>
  );
}

const DESCRIPTION_MAX_LENGTH = 5_000;

function UserProfile({ userFound, onUpdate }) {
  const { user: currentUser } = useUser();
  const [globalMessageObject, setGlobalMessageObject] = useState(null);
  const [isEditingDescription, setIsEditingDescription] = useState(false);

  const isAuthenticatedUser = currentUser && currentUser.username === userFound.username;
  const canUpdate = isAuthenticatedUser && currentUser?.features?.includes('update:user');
  const canUpdateDescription = canUpdate || currentUser?.features?.includes('update:user:others');

  function handleEditDescription() {
    setGlobalMessageObject(null);
    setIsEditingDescription(true);
  }

  function handleEditSuccess(newUser) {
    setIsEditingDescription(false);
    onUpdate(newUser);
  }

  return (
    <>
      {globalMessageObject?.position === 'main' && (
        <Alert variant={globalMessageObject.type === 'danger' ? 'destructive' : 'default'} className="mb-4 w-full">
          <AlertDescription>{globalMessageObject.text}</AlertDescription>
        </Alert>
      )}

      <UserHeader username={userFound.username}>
        <UserFeatures userFound={userFound} />
        <OptionsMenu
          canUpdate={canUpdate}
          isAuthenticatedUser={isAuthenticatedUser}
          onNuke={onUpdate}
          setGlobalMessageObject={setGlobalMessageObject}
          user={currentUser}
          userFound={userFound}
        />
      </UserHeader>

      {!isAuthenticatedUser && (
        <div className="mb-4 w-full">
          <FollowButton targetType="user" targetId={userFound.id} targetName={userFound.username} />
        </div>
      )}

      <div className="mb-2 flex w-full flex-wrap items-end gap-2 break-words">
        <div className="flex flex-1 flex-wrap gap-3">
          {userFound.tabcoins !== undefined && <TabCoinCount amount={userFound.tabcoins} mode="full" />}
          {userFound.tabcash !== undefined && <TabCashCount amount={userFound.tabcash} mode="full" />}
          <div className="ml-1 text-sm text-muted-foreground">
            <PastTime date={userFound.created_at} formatText={(date) => `Membro há ${date}`} direction="ne" />
          </div>
        </div>
      </div>

      {userFound.description && !isEditingDescription && (
        <>
          <div className="mb-2 flex min-h-8 w-full items-end justify-between">
            <p className="pb-1 text-sm font-bold">Descrição</p>
            {canUpdateDescription && (
              <Button variant="ghost" className="text-primary" onClick={handleEditDescription}>
                Editar descrição
              </Button>
            )}
          </div>

          <div className="w-full overflow-hidden rounded-xl border border-border p-4">
            <Viewer value={userFound.description} clobberPrefix={`${userFound.username}-content-`} />
          </div>
        </>
      )}

      {!userFound.description && canUpdateDescription && !isEditingDescription && (
        <Button className="mx-auto mt-1" onClick={handleEditDescription}>
          Criar descrição
        </Button>
      )}

      {isEditingDescription && (
        <DescriptionForm
          user={userFound}
          onCancel={() => setIsEditingDescription(false)}
          onSuccess={handleEditSuccess}
          globalMessageObject={globalMessageObject}
          setGlobalMessageObject={setGlobalMessageObject}
          isAuthenticatedUser={isAuthenticatedUser}
        />
      )}

      {!isEditingDescription && globalMessageObject?.position === 'description' && (
        <Alert variant={globalMessageObject.type === 'danger' ? 'destructive' : 'default'} className="mt-3 w-full">
          <AlertDescription>{globalMessageObject.text}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

function DescriptionForm({
  user: profileUser,
  onCancel,
  onSuccess,
  globalMessageObject,
  setGlobalMessageObject,
  isAuthenticatedUser,
}) {
  const [description, setDescription] = useState(profileUser.description ?? '');
  const [isPosting, setIsPosting] = useState(false);
  const [errorObject, setErrorObject] = useState();

  const confirm = useConfirm();

  async function handleSubmit(event) {
    event.preventDefault();

    clearMessages();

    if (profileUser.description === description) {
      setGlobalMessageObject({
        type: 'warning',
        position: 'description',
        text: 'A descrição não foi alterada.',
      });
      return;
    }

    const confirmSubmit = !isAuthenticatedUser
      ? await confirm({
          title: 'Tem certeza que deseja salvar as alterações?',
          content: (
            <span>
              Você está editando a descrição do usuário &quot;<strong>{profileUser.username}</strong>&quot;.
            </span>
          ),
          cancelButtonContent: 'Cancelar',
          confirmButtonContent: 'Sim',
        })
      : true;

    if (!confirmSubmit) return;

    setIsPosting(true);

    try {
      const response = await fetch(`/api/v1/users/${profileUser.username}`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ description: description }),
      });

      const responseBody = await response.json();

      if (response.status === 200) {
        setGlobalMessageObject({
          type: 'success',
          position: 'description',
          text: 'Descrição salva com sucesso!',
        });
        onSuccess(responseBody);
        return;
      }

      if (response.status === 400) {
        setErrorObject(responseBody);
        return;
      }

      if (response.status >= 403) {
        setGlobalMessageObject({
          type: 'danger',
          position: 'description',
          text: createErrorMessage(responseBody),
        });
      }
    } catch (error) {
      setGlobalMessageObject({
        type: 'danger',
        position: 'description',
        text: 'Não foi possível se conectar ao TabNews. Por favor, verifique sua conexão.',
      });
    } finally {
      setIsPosting(false);
    }
  }

  async function handleCancel() {
    const confirmCancel =
      description !== profileUser.description
        ? await confirm({
            title: 'Tem certeza que deseja sair da edição?',
            content: 'A alteração não foi salva e será perdida.',
            cancelButtonContent: 'Cancelar',
            confirmButtonContent: 'Sim',
          })
        : true;

    if (!confirmCancel) return;

    clearMessages();
    onCancel();
  }

  function handleDescriptionChange(value) {
    setDescription(value);
    clearMessages();
  }

  function clearMessages() {
    setErrorObject(undefined);
    setGlobalMessageObject(null);
  }

  function handleKeyDown(event) {
    if (isPosting) return;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      handleSubmit(event);
    } else if (event.key === 'Escape') {
      handleCancel();
    }
  }

  return (
    <form className="w-full" onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <Label htmlFor="description" className="flex min-h-8 items-end pb-1">
          Descrição
        </Label>
        <Editor
          isInvalid={errorObject?.key === 'description' || description.length > DESCRIPTION_MAX_LENGTH}
          value={description}
          onChange={handleDescriptionChange}
          onKeyDown={handleKeyDown}
          clobberPrefix={`${profileUser.username}-content-`}
        />

        <div className="flex w-full">
          {errorObject?.key === 'description' && <p className="text-sm text-destructive">{errorObject.message}</p>}
          <CharacterCount maxLength={DESCRIPTION_MAX_LENGTH} value={description} />
        </div>
      </div>

      {globalMessageObject?.position === 'description' && (
        <Alert variant={globalMessageObject.type === 'danger' ? 'destructive' : 'default'} className="mt-3">
          <AlertDescription>{globalMessageObject.text}</AlertDescription>
        </Alert>
      )}

      <div className="mt-4 flex items-center justify-end gap-3">
        <Button
          variant="ghost"
          type="button"
          disabled={isPosting}
          className="font-normal text-muted-foreground"
          aria-label="Cancelar alteração"
          onClick={handleCancel}>
          Cancelar
        </Button>

        <ButtonWithLoader variant="primary" type="submit" aria-label="Salvar" isLoading={isPosting}>
          Salvar
        </ButtonWithLoader>
      </div>
    </form>
  );
}

function UserFeatures({ userFound }) {
  if (!userFound?.features?.length) return null;

  return (
    <div className="flex items-center gap-2 self-center">
      {userFound.features.includes('nuked') && (
        <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
          nuked
        </span>
      )}
    </div>
  );
}

function OptionsMenu({ canUpdate, isAuthenticatedUser, onNuke, setGlobalMessageObject, user: currentUser, userFound }) {
  const confirm = useConfirm();

  async function handleNuke() {
    setGlobalMessageObject(null);

    const confirmDelete1 = await confirm({
      title: `Atenção: Você está realizando um Nuke!`,
      content: `Deseja banir o usuário "${userFound.username}" e desfazer todas as suas ações?`,
      confirmButtonContent: 'Sim',
      cancelButtonContent: 'Cancelar',
    });

    if (!confirmDelete1) return;

    // Fake delay to avoid multiple accidental clicks
    await new Promise((r) => setTimeout(r, 1000));

    const confirmDelete2 = await confirm({
      title: `Nuke em "${userFound.username}"`,
      content: `Confirme novamente esta operação.`,
    });

    if (!confirmDelete2) return;

    const payload = {
      ban_type: 'nuke',
    };

    const response = await fetch(`/api/v1/users/${userFound.username}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const responseBody = await response.json();

    if (response.status === 200) {
      onNuke(responseBody);
      return;
    }

    setGlobalMessageObject({
      type: 'danger',
      position: 'main',
      text: createErrorMessage(responseBody),
    });
  }

  const canNuke =
    !isAuthenticatedUser && currentUser?.features?.includes('ban:user') && !userFound?.features?.includes('nuked');
  if (!canNuke && !canUpdate) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="ml-auto h-8 w-8 self-center" aria-label="Editar usuário">
          <KebabHorizontalIcon size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canUpdate && (
          <DropdownMenuItem asChild>
            <a href="/perfil" className="flex items-center gap-2">
              <GearIcon size={14} />
              Editar perfil
            </a>
          </DropdownMenuItem>
        )}
        {canNuke && (
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={handleNuke}>
            <CircleSlashIcon size={14} />
            Nuke
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export async function getStaticPaths() {
  const relevantResults = await content.findWithStrategy({
    strategy: 'relevant',
    where: {
      parent_id: null,
      status: 'published',
    },
    attributes: {
      exclude: ['body'],
    },
    page: 1,
    per_page: 100,
  });

  const paths = relevantResults.rows.map((content) => {
    return {
      params: {
        username: content.owner_username,
      },
    };
  });

  return {
    paths,
    fallback: 'blocking',
  };
}

export const getStaticProps = getStaticPropsRevalidate(async (context) => {
  const userTryingToGet = user.createAnonymous();

  try {
    context.params = validator(context.params, {
      username: 'required',
    });
  } catch (error) {
    return {
      notFound: true,
    };
  }

  let secureUserFound;

  try {
    const userFound = await user.findOneByUsername(context.params.username, { withBalance: true });

    secureUserFound = authorization.filterOutput(userTryingToGet, 'read:user', userFound);
  } catch (error) {
    // `user` model will throw a `NotFoundError` if the user is not found.
    if (error instanceof NotFoundError) {
      return {
        notFound: true,
        revalidate: 1,
      };
    }

    throw error;
  }

  return {
    props: {
      userFound: JSON.parse(JSON.stringify(secureUserFound)),
    },

    revalidate: 10,
  };
});

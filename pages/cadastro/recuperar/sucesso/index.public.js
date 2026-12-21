import { DefaultLayout, Link } from '@/TabNewsUI';

export default function ConfirmRecoverPassword() {
  return (
    <DefaultLayout containerWidth="medium" metadata={{ title: 'Nova senha definida com sucesso!' }}>
      <div className="mx-auto mt-10 flex w-full max-w-2xl flex-col items-center gap-4 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Nova senha definida com sucesso!</h1>
        <p className="text-muted-foreground">
          Agora você pode fazer o{' '}
          <Link href="/login" className="font-medium text-primary-strong underline underline-offset-4">
            Login
          </Link>{' '}
          utilizando esta nova senha.
        </p>
      </div>
    </DefaultLayout>
  );
}

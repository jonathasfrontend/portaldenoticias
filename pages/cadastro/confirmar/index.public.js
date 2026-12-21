import { useEffect, useState } from 'react';

import { DefaultLayout } from '@/TabNewsUI';

export default function ConfirmSignup() {
  const [email, setEmail] = useState('');

  useEffect(() => {
    const userEmail = localStorage.getItem('registrationEmail');
    localStorage.removeItem('registrationEmail');
    setEmail(userEmail);
  }, []);

  return (
    <DefaultLayout containerWidth="medium" metadata={{ title: 'Confirme seu email' }}>
      <div className="mx-auto mt-10 flex w-full max-w-2xl flex-col items-center gap-4 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Confira seu e-mail: {email}</h1>
        <p className="text-muted-foreground">
          Caso o e-mail esteja disponível, você receberá um link para confirmar seu cadastro e ativar a sua conta.
        </p>
      </div>
    </DefaultLayout>
  );
}

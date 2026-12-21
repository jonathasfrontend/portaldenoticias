import Image from 'next/image';

import { DefaultLayout, Link } from '@/TabNewsUI';
import botDeadFaceDarkTransparent from 'public/brand/bot-dead-face-dark-transparent.svg';

export default function Custom500() {
  return (
    <DefaultLayout metadata={{ title: '500 - Erro Interno Não Esperado' }}>
      <div className="flex min-h-[calc(90vh-64px)] w-full flex-col items-center justify-center gap-2 text-center">
        <div className="flex items-center gap-4">
          <Image
            src={botDeadFaceDarkTransparent.src}
            height={100}
            width={100}
            className="opacity-70"
            alt="Ícone do Bot desacordado"
          />
          <div className="h-20 w-px bg-border" aria-hidden="true" />
          <p className="font-display text-6xl font-semibold tracking-tight text-foreground">500</p>
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Um erro interno não esperado aconteceu.</h1>
        <Link href="/" className="mt-2 text-primary-strong underline underline-offset-4 hover:text-primary">
          Retornar à tela inicial
        </Link>
      </div>
    </DefaultLayout>
  );
}

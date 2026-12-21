import GoToTopButton from '@/GoToTopButton';
import { cn } from '@/lib/utils';
import { BreakingBar, Footer, Header, NewsletterForm, SectionNav } from '@/TabNewsUI';
import { Head } from 'pages/interface';

const WIDTH_CLASSES = {
  small: 'max-w-xl',
  medium: 'max-w-3xl',
  large: 'max-w-6xl',
};

export default function DefaultLayout({ children, containerWidth = 'large', metadata }) {
  const widthClass = WIDTH_CLASSES[containerWidth] || WIDTH_CLASSES.large;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {metadata && <Head metadata={metadata} />}
      {
        // eslint-disable-next-line github/a11y-no-visually-hidden-interactive-element -- skip link vis?vel ao receber foco
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-foreground focus:shadow-md focus:outline-none focus:ring-2 focus:ring-ring">
          Pular para o conte?do
        </a>
      }

      <Header />

      <div className={cn('mx-auto w-full px-4 pt-3', widthClass)}>
        <BreakingBar />
        <SectionNav />
      </div>

      <main
        id="conteudo"
        tabIndex={-1}
        className={cn('mx-auto flex w-full min-w-0 flex-1 flex-col px-4 pb-4 pt-3', widthClass)}>
        {children}
      </main>

      <div className={cn('mx-auto w-full px-4', widthClass)}>
        <NewsletterForm />
      </div>

      <Footer className={cn('mx-auto w-full px-4 pt-3', widthClass)} />

      <GoToTopButton target="header" />
    </div>
  );
}

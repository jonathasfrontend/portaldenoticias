import NextDocument, { Head, Html, Main, NextScript } from 'next/document';
import Script from 'next/script';

import { THEME_INLINE_SCRIPT } from 'pages/interface/theme-script.js';

const DocumentBase = NextDocument?.default ?? NextDocument;

export default class MyDocument extends DocumentBase {
  render() {
    return (
      <Html lang="pt-BR" suppressHydrationWarning>
        <Head>
          <link
            rel="stylesheet"
            href="https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css"
            integrity="sha384-5TcZemv2l/9On385z///+d7MSYlvIEw9FuZTIdZ14vJLqWphw7e7ZPuOiCHJcFCP"
            crossOrigin="anonymous"
          />
        </Head>
        <body>
          <Main />
          <Script id="theme" strategy="beforeInteractive">
            {THEME_INLINE_SCRIPT}
          </Script>
          <NextScript />
        </body>
      </Html>
    );
  }
}

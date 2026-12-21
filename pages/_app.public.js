import { RevalidateProvider } from 'next-swr';
import { useEffect, useState } from 'react';
import { SWRConfig } from 'swr';
import '@tabnews/ui/css';
import './interface/styles/globals.css';

import ConsentBanner, { readAnalyticsConsent } from '@/ConsentBanner';
import { ThemeProvider, Turnstile } from '@/TabNewsUI';
import { Analytics, DefaultHead, UserProvider } from 'pages/interface';

import { inter, newsreader } from './interface/fonts';

async function SWRFetcher(resource, init) {
  const response = await fetch(resource, init);

  if (!response.ok) {
    // Preserva o corpo da API (message/action/error_id) para que os
    // componentes exibam o erro real em vez de "Bad Request" genérico (BUG-015).
    let responseBody = null;

    try {
      responseBody = await response.json();
    } catch {
      responseBody = null;
    }

    const error = new Error(responseBody?.message ?? response.statusText);
    error.action = responseBody?.action;
    error.error_id = responseBody?.error_id;
    error.status = response.status;
    throw error;
  }

  const responseBody = await response.json();

  return { body: responseBody, headers: response.headers };
}

function MyApp({ Component, pageProps }) {
  // `null` (e não `undefined`): o banner precisa renderizar no HTML estático
  // e só sumir pós-hidratação se houver decisão salva no localStorage.
  const [analyticsConsent, setAnalyticsConsent] = useState(null);
  const fontClassName = `${inter.variable} ${newsreader.variable}`;

  useEffect(() => {
    setAnalyticsConsent(readAnalyticsConsent());
  }, []);

  // As variáveis das fontes ficam no wrapper SSR (`display: contents`); no
  // documentElement também cobrem portais Radix renderizados fora da árvore.
  useEffect(() => {
    document.documentElement.classList.add(inter.variable, newsreader.variable);

    return () => {
      document.documentElement.classList.remove(inter.variable, newsreader.variable);
    };
  }, []);

  // PWA (Fase 3, Item 6): registra o service worker único (`public/sw.js`)
  // para todos os visitantes; o push da Fase 1 reaproveita o mesmo registro.
  // Em desenvolvimento o registro fica desligado para não cachear HMR.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);

  return (
    <div className={fontClassName} style={{ display: 'contents' }}>
      <ThemeProvider>
        <Turnstile />
        <UserProvider>
          <DefaultHead />
          <SWRConfig value={{ fetcher: SWRFetcher }}>
            <RevalidateProvider swr={{ swrPath: '/api/v1/swr', ...pageProps.swr }}>
              <Component {...pageProps} />
            </RevalidateProvider>
          </SWRConfig>
          {analyticsConsent === null && <ConsentBanner onDecide={setAnalyticsConsent} />}
          <Analytics hasConsent={analyticsConsent === 'accepted'} />
        </UserProvider>
      </ThemeProvider>
    </div>
  );
}

export default MyApp;

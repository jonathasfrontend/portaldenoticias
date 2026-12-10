import { RevalidateProvider } from 'next-swr';
import { useEffect, useState } from 'react';
import { SWRConfig } from 'swr';
import '@tabnews/ui/css';

import ConsentBanner, { readAnalyticsConsent } from '@/ConsentBanner';
import { ThemeProvider, Turnstile } from '@/TabNewsUI';
import { Analytics, DefaultHead, UserProvider } from 'pages/interface';

async function SWRFetcher(resource, init) {
  const response = await fetch(resource, init);

  if (!response.ok) {
    throw new Error(response.statusText);
  }

  const responseBody = await response.json();

  return { body: responseBody, headers: response.headers };
}

const fallbackData = { body: null, headers: {} };

function MyApp({ Component, pageProps }) {
  const [analyticsConsent, setAnalyticsConsent] = useState(undefined);

  useEffect(() => {
    setAnalyticsConsent(readAnalyticsConsent());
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
    <ThemeProvider>
      <Turnstile />
      <UserProvider>
        <DefaultHead />
        <SWRConfig value={{ fetcher: SWRFetcher, fallbackData }}>
          <RevalidateProvider swr={{ swrPath: '/api/v1/swr', ...pageProps.swr }}>
            <Component {...pageProps} />
          </RevalidateProvider>
        </SWRConfig>
        {analyticsConsent === null && <ConsentBanner onDecide={setAnalyticsConsent} />}
        <Analytics hasConsent={analyticsConsent === 'accepted'} />
      </UserProvider>
    </ThemeProvider>
  );
}

export default MyApp;

// Service worker único do TabNews (Fase 3, Item 6).
// Acumula duas responsabilidades sobre o MESMO escopo `/`:
//   1. Web push (Fase 1): `push` + `notificationclick`.
//   2. PWA offline: shell `/offline`, navegação network-first com fallback
//      para a última cópia visitada e assets em stale-while-revalidate.
// APIs (`/api/*`) e rotas de conta (`/login`, `/painel`, etc.) não entram no
// cache: dados de leitura já têm Cache-Control próprio, o service worker
// nunca deve servir resposta de sessão/429 e páginas autenticadas não podem
// sobreviver ao logout.

const CACHE_VERSION = 'tabnews-v3';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const RUNTIME_CACHE_LIMIT = 60;
const OFFLINE_URL = '/offline';
const PRECACHE_URLS = [OFFLINE_URL, '/manifest.json', '/favicon.ico'];
// Rotas de conta/sessão nunca entram no cache: o HTML pode conter estado
// autenticado e o logout não seria suficiente para escondê-lo (SEC-014).
const NO_CACHE_PREFIXES = [
  '/api/',
  '/login',
  '/cadastro',
  '/painel',
  '/conta',
  '/perfil',
  '/assinatura',
  '/recuperar-senha',
  '/mudar-senha',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(CACHE_VERSION)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();

  if (keys.length <= RUNTIME_CACHE_LIMIT) {
    return;
  }

  await Promise.all(keys.slice(0, keys.length - RUNTIME_CACHE_LIMIT).map((key) => cache.delete(key)));
}

function isNoCachePathname(pathname) {
  return NO_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

async function networkFirstNavigation(request) {
  if (isNoCachePathname(new URL(request.url).pathname)) {
    return fetch(request);
  }

  try {
    const response = await fetch(request);

    if (response.ok) {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      await trimRuntimeCache(cache);
    }

    return response;
  } catch {
    const cachedResponse = await caches.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

    const offlineResponse = await caches.match(OFFLINE_URL);

    return (
      offlineResponse ??
      new Response('<h1>Você está offline</h1>', {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    );
  }
}

async function staleWhileRevalidate(request) {
  const cachedResponse = await caches.match(request);

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        const cache = await caches.open(RUNTIME_CACHE);
        await cache.put(request, response.clone());
        await trimRuntimeCache(cache);
      }

      return response;
    })
    .catch(() => null);

  return cachedResponse ?? (await networkPromise) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});

// Logout (SEC-014): a página avisa o service worker para descartar o cache
// runtime, que pode conter páginas visitadas em sessão autenticada.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_CACHE') {
    event.waitUntil(caches.delete(RUNTIME_CACHE));
  }
});

self.addEventListener('push', (event) => {
  let data = { title: 'TabNews', body: 'Nova notícia publicada', icon: '/favicon.ico' };

  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { title: 'TabNews', body: event.data.text() || 'Nova atualização', icon: '/favicon.ico' };
    }
  }

  const options = {
    body: data.body || '',
    icon: data.icon || '/favicon.ico',
    badge: data.icon || '/favicon.ico',
    tag: data.tag || 'tabnews-push',
    data: data.url ? { url: data.url } : {},
    actions: data.actions
      ? data.actions.map((action) => ({
          action: action.action,
          title: action.title,
        }))
      : [],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const url = event.notification.data && event.notification.data.url ? event.notification.data.url : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url === url && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url);
      }
    }),
  );
});

self.addEventListener('notificationclose', () => {
  // Sem ação necessária ao fechar a notificação.
});

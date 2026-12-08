// Service worker do TabNews — recebe pushes de web push e exibe notificação.
// Escopo: raiz do site (/). Registrado no layout via navigator.serviceWorker.register('/sw.js').

const CACHE_NAME = 'tabnews-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME));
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

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if (client.url === url && 'focus' in client) {
        return client.focus();
      }
    }
    if (self.clients.openWindow) {
      return self.clients.openWindow(url);
    }
  }));
});

self.addEventListener('notificationclose', (event) => {
  // Sem ação necessária ao fechar a notificação.
});

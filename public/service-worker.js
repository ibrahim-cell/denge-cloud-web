const CACHE_NAME = 'denge-static-v1.4.32-brand-pack-20261230-2';
const VITE_PRECACHE = [];
const CORE = [...VITE_PRECACHE, './', './index.html', './cloud-config.js', './cloud-sync.js', './export-tools.js', './site.webmanifest', '/assets/brand/denge-wallet-192.png', '/assets/brand/denge-wallet-180.png', '/assets/brand/denge-wallet-32.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

/* Web Push notifications are shown by the operating system notification tray.
   The server still needs to send a Push API message to a saved subscription. */
self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = String(payload.title || 'Denge').slice(0, 80);
  const body = String(payload.body || payload.message || 'Denge’de yeni bir güncelleme var.').slice(0, 240);
  const tag = String(payload.tag || payload.releaseId || 'denge-update').slice(0, 100);
  const rawUrl = payload.url || './';
  let targetUrl = './';
  try {
    const candidate = new URL(rawUrl, self.location.origin);
    if (candidate.origin === self.location.origin) targetUrl = candidate.href;
  } catch (_) {}
  const options = {
    body,
    icon: '/assets/brand/denge-wallet-192.png',
    badge: '/assets/brand/denge-wallet-192.png',
    tag,
    renotify: false,
    data: { url: targetUrl, releaseId: String(payload.releaseId || tag).slice(0, 100) }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const rawUrl = event.notification && event.notification.data && event.notification.data.url;
  let targetUrl = self.location.origin + '/';
  try {
    const candidate = new URL(rawUrl || './', self.location.origin);
    if (candidate.origin === self.location.origin) targetUrl = candidate.href;
  } catch (_) {}
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.navigate(targetUrl);
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/')) return;
  // Always check the public client config online first so a newly-added
  // Supabase project URL/key is not hidden behind a stale offline cache.
  if (url.pathname.endsWith('/cloud-sync.js')) {
    event.respondWith(fetch(request, { cache: 'no-store' }).then(response => {
      if (response && response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(() => caches.match(request)));
    return;
  }
  if (url.pathname.endsWith('/cloud-config.js')) {
    event.respondWith(fetch(request).then(response => {
      if (response && response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(() => caches.match(request)));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response && response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy)); }
      return response;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
    return response;
  })));
});

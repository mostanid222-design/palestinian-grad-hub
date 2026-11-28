const CACHE_NAME = 'pal-grad-hub-v10';
const ASSETS = ['./', './index.html', './ngo.html', './manifest.json', './app.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  // Skip live weather / OpenAlex APIs from SW cache
  if (reqUrl.hostname.includes('open-meteo.com') || reqUrl.hostname.includes('openalex.org')) return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((resp) => {
          if (resp && (resp.status === 200 || resp.type === 'opaque')) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return resp;
        })
        .catch(() => null);

      if (cached) return cached;
      return networkFetch.then((resp) => {
        if (resp) return resp;
        if (reqUrl.origin === self.location.origin) {
          if (reqUrl.pathname.endsWith('ngo.html')) return caches.match('./ngo.html');
          return caches.match('./index.html');
        }
        return new Response('', { status: 503, statusText: 'Offline' });
      });
    })
  );
});

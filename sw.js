const CACHE_NAME = 'pal-grad-hub-v29-1';
const REQUIRED_FILES = ['index.html'];
const OPTIONAL_FILES = ['ngo.html', 'app.js', 'manifest.json', 'palestinian_graduate_research_hub.html'];
const EXTERNAL_OPTIONAL = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'
];

function scopeUrl(rel) {
  return new URL(rel, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const rel of REQUIRED_FILES) {
      const u = scopeUrl(rel);
      const resp = await fetch(u);
      if (!resp || !resp.ok) throw new Error('Failed to cache ' + rel);
      await cache.put(u, resp.clone());
    }
    const idxResp = await cache.match(scopeUrl('index.html'));
    if (idxResp) {
      await cache.put(scopeUrl('./'), idxResp.clone());
    }
    await Promise.allSettled(OPTIONAL_FILES.map(async (rel) => {
      const u = scopeUrl(rel);
      const r = await fetch(u);
      if (r && r.ok) await cache.put(u, r.clone());
    }));
    await Promise.allSettled(EXTERNAL_OPTIONAL.map(async (u) => {
      const r = await fetch(u, { mode: 'no-cors' });
      if (r) await cache.put(u, r.clone());
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'FORCE_CACHE_ALL') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      const all = [...REQUIRED_FILES, ...OPTIONAL_FILES];
      await Promise.allSettled(all.map(async (rel) => {
        try {
          const u = scopeUrl(rel);
          const r = await fetch(u, { cache: 'reload' });
          if (r && r.ok) {
            await cache.put(u, r.clone());
            if (rel === 'index.html') await cache.put(scopeUrl('./'), r.clone());
          }
        } catch (e) {}
      }));
      await Promise.allSettled(EXTERNAL_OPTIONAL.map(async (u) => {
        try {
          const r = await fetch(u, { mode: 'no-cors' });
          if (r) await cache.put(u, r.clone());
        } catch (e) {}
      }));
      const clients = await self.clients.matchAll();
      clients.forEach(c => c.postMessage({ type: 'CACHE_COMPLETE', cacheName: CACHE_NAME }));
    })());
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  if (
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebasedatabase.app') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('openalex.org') ||
    url.hostname.includes('docs.google.com')
  ) {
    return;
  }

  if (event.request.mode === 'navigate' || (event.request.headers.get('accept') || '').includes('text/html')) {
    const relTarget = url.pathname.endsWith('ngo.html')
      ? 'ngo.html'
      : url.pathname.endsWith('palestinian_graduate_research_hub.html')
      ? 'palestinian_graduate_research_hub.html'
      : 'index.html';
    const targetUrl = scopeUrl(relTarget);

    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached =
        (await cache.match(event.request, { ignoreSearch: true })) ||
        (await cache.match(targetUrl)) ||
        (await cache.match(scopeUrl('index.html'))) ||
        (await cache.match(scopeUrl('./')));

      const netPromise = fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          cache.put(targetUrl, resp.clone()).catch(() => {});
          if (relTarget === 'index.html') cache.put(scopeUrl('./'), resp.clone()).catch(() => {});
        }
        return resp;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(netPromise);
        return cached;
      }
      const netResp = await netPromise;
      if (netResp) return netResp;
      return (await caches.match(scopeUrl('index.html'))) || new Response('Offline — افتح المنصة مرة واحدة مع اتصال الإنترنت للحفظ الكامل.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request, { ignoreSearch: true });
    const netPromise = fetch(event.request).then((resp) => {
      if (resp && (resp.status === 200 || resp.type === 'opaque')) {
        cache.put(event.request, resp.clone()).catch(() => {});
      }
      return resp;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(netPromise);
      return cached;
    }
    const netResp = await netPromise;
    return netResp || new Response('', { status: 503, statusText: 'Offline' });
  })());
});

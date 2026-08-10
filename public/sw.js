// Service Worker do FinControl: cache básico para abrir o app offline.
// Os dados em si ficam no cache offline do Firestore.
const CACHE = 'fincontrol-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Só trata GET do próprio site (Firestore/Gemini passam direto)
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      })
      .catch(() =>
        caches.match(request).then(cached => cached || caches.match('/index.html'))
      )
  );
});

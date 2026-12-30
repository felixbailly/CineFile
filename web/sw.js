/* Keeps CineFile on the device so it opens without internet. The page itself puts a new version here when you press Update. */
const HERE = new URL('./', self.location).href;
self.addEventListener('install', e => e.waitUntil(caches.open('cinefile').then(async c => { if (!await c.match(HERE)) await c.add(new Request(HERE, { cache: 'reload' })); await c.addAll(['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']); }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HERE)) return;
  if (e.request.mode === 'navigate' && u.pathname === new URL(HERE).pathname) return e.respondWith(caches.open('cinefile').then(async c => await c.match(HERE) || fetch(e.request)));
  if (/\/(version\.json|CineFile\.html)$/.test(u.pathname)) return; // always from the internet
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});

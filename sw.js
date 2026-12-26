// Prvo mreža (uvek najnovija verzija), a bez interneta sačuvana kopija.
const C = 'azimut-9', F = ['./', 'style.css', 'app.js', 'scan.js', 'sync.js', 'fb-1/firebase-app.js', 'fb-1/firebase-auth.js', 'fb-1/firebase-firestore.js', 'font.woff2', 'font-ext.woff2', 'manifest.webmanifest', 'azimut-180.png', 'azimut-192.png', 'azimut-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('azimut-') && x !== C && x !== 'azimut-ocr-1').map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // Čitač slika je veliki i ne menja se (nova verzija = nova fascikla), pa se preuzima samo jednom.
  if (e.request.url.includes('/ocr-1/')) return e.respondWith(caches.open('azimut-ocr-1').then(async c => {
    const old = await c.match(e.request); if (old) return old;
    const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r;
  }));
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});

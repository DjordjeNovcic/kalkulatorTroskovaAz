// Prvo mreža (uvek najnovija verzija), a bez interneta sačuvana kopija.
const C = 'azimut-11', F = ['./', 'style.css', 'app.js', 'sync.js', 'voice.js', 'podsetnik/Kod.gs', 'podsetnik/appsscript.json', 'fb-1/firebase-app.js', 'fb-1/firebase-auth.js', 'fb-1/firebase-firestore.js', 'font.woff2', 'font-ext.woff2', 'manifest.webmanifest', 'azimut-180.png', 'azimut-192.png', 'azimut-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('azimut-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});

// Responde siempre con la copia guardada, para que abra al instante aunque el wifi del local sea malo,
// y se actualiza por detras: los cambios se ven la siguiente vez que se abre.
const CACHE = 'atajos-v1';
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'motor.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const guardado = await c.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!guardado) return red;
    e.waitUntil(red.catch(() => {}));
    return guardado;
  }));
});

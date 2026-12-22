// Responde siempre con la copia guardada, para que abra al instante aunque el wifi del local sea malo.
// Cada vez que se abre, baja por detras la version nueva completa: se ve la siguiente vez que se abre.
const CACHE = 'atajos-v1';
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'motor.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];

// Todo o nada, para no mezclar archivos de dos versiones. 'no-cache' pregunta siempre
// al servidor, aunque el hosting mande guardar los archivos un año.
async function actualizar() {
  const nuevos = await Promise.all(ARCHIVOS.map(async a => {
    const r = await fetch(a, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${a}: ${r.status}`);
    return [a, r];
  }));
  const c = await caches.open(CACHE);
  await Promise.all(nuevos.map(([a, r]) => c.put(a, r)));
}

self.addEventListener('install', e => {
  e.waitUntil(actualizar());
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.mode === 'navigate') {
    // La espera deja que la pagina termine de cargar entera de la copia guardada.
    e.waitUntil(new Promise(ok => setTimeout(ok, 3000)).then(actualizar).catch(() => {}));
  }
  e.respondWith(caches.open(CACHE)
    .then(c => c.match(e.request, { ignoreSearch: true }))
    .then(guardado => guardado ?? fetch(e.request)));
});

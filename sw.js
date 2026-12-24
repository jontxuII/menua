// Guarda la app en caché para que abra rápido y funcione sin conexión.
// Sube VERSION cada vez que publiques cambios.
const VERSION = 'v38';
const ARCHIVOS = [
  './', 'index.html', 'manifest.json', 'css/styles.css', 'js/app.js', 'js/store.js', 'js/config.js', 'js/i18n.js', 'js/nutricion.js', 'js/ingredientes-base.js', 'js/temporada.js',
  'icons/apple-180.png', 'icons/icono-192.png', 'icons/icono-512.png', 'icons/icono-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Archivos de la app: primero la red (para coger cambios) y, si no hay, la caché.
// Las peticiones a Supabase (otro dominio) no se tocan.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // no-cache: pregunta siempre al servidor si hay versión nueva (evita la caché HTTP
    // de GitHub Pages, que guarda los archivos 10 minutos)
    fetch(e.request, { cache: 'no-cache' })
      .then(r => {
        const copia = r.clone();
        caches.open(VERSION).then(c => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});

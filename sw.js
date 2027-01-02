// Guarda la app en caché para que abra rápido y funcione sin conexión.
// Sube VERSION cada vez que publiques cambios.
const VERSION = 'v47';
const ARCHIVOS = [
  './', 'index.html', 'manifest.json', 'css/styles.css', 'js/app.js', 'js/store.js', 'js/config.js', 'js/i18n.js', 'js/nutricion.js', 'js/ingredientes-base.js', 'js/temporada.js', 'js/dibujos.js', 'css/temas.css',
  'icons/apple-180.png', 'icons/icono-192.png', 'icons/icono-512.png', 'icons/icono-maskable-512.png',
];
// Letras y dibujos de los temas
const TEMAS = [
  'fonts/bitter.woff2', 'fonts/fredoka.woff2', 'fonts/grandstander.woff2', 'fonts/nunito.woff2',
  'img/platos/agridulce.svg', 'img/platos/albondigas.svg', 'img/platos/alubias.svg', 'img/platos/arroz-blanco.svg', 'img/platos/arroz.svg',
  'img/platos/berenjena.svg', 'img/platos/bizcocho.svg', 'img/platos/bocadillo.svg', 'img/platos/carbonara.svg', 'img/platos/costilla.svg',
  'img/platos/crema-naranja.svg', 'img/platos/crema.svg', 'img/platos/croquetas.svg', 'img/platos/empanada.svg', 'img/platos/ensalada.svg',
  'img/platos/filete.svg', 'img/platos/flan.svg', 'img/platos/fruta.svg', 'img/platos/galletas.svg', 'img/platos/gambas.svg',
  'img/platos/garbanzos.svg', 'img/platos/generico-primero.svg', 'img/platos/hamburguesa.svg', 'img/platos/helado.svg', 'img/platos/huevos.svg',
  'img/platos/lasana.svg', 'img/platos/lentejas.svg', 'img/platos/macarrones.svg', 'img/platos/magdalenas.svg', 'img/platos/merluza.svg',
  'img/platos/patatas.svg', 'img/platos/pizza.svg', 'img/platos/pollo.svg', 'img/platos/riojana.svg', 'img/platos/salmon.svg',
  'img/platos/salmorejo.svg', 'img/platos/sopa.svg', 'img/platos/tarta.svg', 'img/platos/tofu.svg', 'img/platos/tortilla.svg',
  'img/platos/tortitas.svg', 'img/platos/trigueros.svg', 'img/platos/verduras.svg', 'img/platos/yogur.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll([...ARCHIVOS, ...TEMAS])).then(() => self.skipWaiting()));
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

/* Service worker de Marchando: deja la app abrir sin conexión.
 * - Archivos de la app (mismo origen): se sirven de caché al instante y se refrescan en segundo plano.
 * - Carta (Google Sheets) y Apps Script: nunca pasan por aquí (la app ya guarda su propia copia de la carta y
 *   maneja los errores de red de las comandas). Sube VERSION al cambiar archivos para forzar la actualización. */
var VERSION = 'marchando-v6';
var SHELL = [
  './', 'index.html', 'comandas.css', 'comandas.js', 'config.js', 'manifest.webmanifest',
  'fonts/fonts.css', 'fonts/BigShouldersDisplay.woff2', 'fonts/InstrumentSans-400-700.woff2',
  '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/favicon-32.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Solo los archivos de la app (carpeta /comandas/ y los iconos de la lista). Todo lo demás pasa de largo.
  var propio = url.pathname.indexOf('/comandas/') === 0 || SHELL.indexOf(url.pathname) > -1;
  if (!propio) return;
  e.respondWith(caches.open(VERSION).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});

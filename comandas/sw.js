/* Service worker de Marchando: deja la app abrir sin conexión y recoge las versiones nuevas al abrirse.
 * - Archivos de la app (HTML, JS, CSS, configuración): primero se pide la versión nueva a la red (saltándose la
 *   caché del navegador, que en GitHub Pages guarda los archivos 10 minutos). Si no hay red, o tarda más de 2,5 s,
 *   se usa la copia guardada y la nueva se descarga igualmente para la próxima vez.
 * - Fuentes e iconos (casi nunca cambian): se sirven de caché al instante y se refrescan en segundo plano.
 * - Carta (Google Sheets) y Apps Script: nunca pasan por aquí (la app guarda su propia copia de la carta y maneja
 *   los errores de red de las comandas). Sube VERSION al cambiar archivos para renovar la caché. */
var VERSION = 'marchando-v10';
var ESPERA_RED_MS = 2500;
var SHELL = [
  './', 'index.html', 'comandas.css', 'comandas.js', 'config.js', 'manifest.webmanifest',
  'fonts/fonts.css', 'fonts/BigShouldersDisplay.woff2', 'fonts/InstrumentSans-400-700.woff2',
  '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/favicon-32.png'
];

self.addEventListener('install', function (e) {
  // cache: 'reload' = descarga siempre la versión actual, sin tirar de la caché del navegador
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Red primero, con la copia guardada como respaldo
function redPrimero(req, cache) {
  return new Promise(function (resolve) {
    var resuelto = false;
    var copia = cache.match(req, { ignoreSearch: true });
    var reloj = null;
    var responder = function (r) { if (!resuelto && r) { resuelto = true; clearTimeout(reloj); resolve(r); } };
    reloj = setTimeout(function () { copia.then(responder); }, ESPERA_RED_MS);
    fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(function (res) {
      if (res && res.ok) cache.put(req, res.clone());
      responder(res);
    }).catch(function () {
      copia.then(function (c) { if (!resuelto) { resuelto = true; clearTimeout(reloj); resolve(c || Response.error()); } });
    });
  });
}

// Caché primero, refrescando en segundo plano
function cachePrimero(req, cache) {
  return cache.match(req, { ignoreSearch: true }).then(function (hit) {
    var red = fetch(req).then(function (res) {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(function () { return hit; });
    return hit || red;
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Solo los archivos de la app (carpeta /comandas/ y los iconos de la lista). Todo lo demás pasa de largo.
  var propio = url.pathname.indexOf('/comandas/') === 0 || SHELL.indexOf(url.pathname) > -1;
  if (!propio) return;
  var estatico = /\/fonts\/|\.(png|woff2?)$/.test(url.pathname);
  e.respondWith(caches.open(VERSION).then(function (cache) {
    return estatico ? cachePrimero(req, cache) : redPrimero(req, cache);
  }));
});

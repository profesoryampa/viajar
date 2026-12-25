// Service worker: deja la app usable sin conexión.
const CACHE = 'viajar-v32';
const DATOS = 'viajar-datos'; // clima y cotizaciones: se conservan al actualizar la app
const SHELL = ['./', './index.html', './pasaje.js', './traslados.js', './consejos.js', './inicio.js', './uso.js', './revisor.js', './offline.js', './dias.js', './compartir.js', './equipaje.js', './escalas.js', './pagos.js', './subte.js', './lugares.js', './reservas.js', './pasajeros.js', './copias.js', './hospedaje.js', './fronteras.js', './resumenpdf.js', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
// Datos que conviene tener a mano sin conexión (último clima y cotizaciones vistos)
const DATA_HOSTS = ['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'archive-api.open-meteo.com', 'open.er-api.com', 'dolarapi.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: u.startsWith('./') ? 'reload' : 'default' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== DATOS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  const propio = u.origin === location.origin;
  if (u.hostname === 'unpkg.com') { // librerías: no cambian, primero caché
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => guardar(req, res))));
    return;
  }
  const caja = propio ? CACHE : DATOS;
  if (propio || DATA_HOSTS.includes(u.hostname)) { // primero red, si no hay, lo último guardado
    e.respondWith(fetch(req, propio ? { cache: 'no-cache' } : {}).then(res => guardar(req, res, caja)).catch(() => caches.match(req, { ignoreSearch: propio })));
  }
  // el resto (teselas del mapa, etc.) va directo a la red
});
function guardar(req, res, caja = CACHE) {
  if (res && res.ok) { const copia = res.clone(); caches.open(caja).then(c => c.put(req, copia)); }
  return res;
}

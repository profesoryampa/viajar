// Service worker: deja la app usable sin conexión.
// Nunca guarda respuestas de la API ni páginas de cuenta: los viajes están en el almacenamiento de cada persona.
const APP = 'viajar-app-v1'; // la página principal y los archivos de la versión que abrió bien
const LIBRERIAS = 'viajar-librerias-v1';
const DATOS = 'viajar-datos'; // clima y cotizaciones: se conservan al actualizar la app
const HOSTS_DATOS = ['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'archive-api.open-meteo.com', 'open.er-api.com', 'dolarapi.com'];
const FIJOS = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(APP)
      .then((c) => c.addAll(FIJOS))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => ![APP, LIBRERIAS, DATOS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// La página avisa que abrió bien y qué archivos usó: recién ahí esa versión reemplaza a la guardada.
// Así, si la conexión se corta a mitad de una actualización, sin internet sigue abriendo la anterior completa.
self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'listo') return;
  e.waitUntil(
    (async () => {
      const c = await caches.open(APP);
      const usados = new Set(e.data.archivos);
      await Promise.all([...usados].map(async (u) => (await c.match(u)) || c.add(u)));
      const pagina = await fetch('/', { cache: 'no-cache' });
      const html = await pagina.clone().text();
      // Si justo se publicó otra versión, se deja la que estaba: la nueva se guarda la próxima vez que se abra
      const propios = [...html.matchAll(/\/_next\/static\/[^"'\\ ]+\.(?:js|css)/g)].map((m) => new URL(m[0], location.origin).href);
      if (!pagina.ok || !propios.every((u) => usados.has(u))) return;
      await c.put('/', pagina);
      for (const r of await c.keys()) if (new URL(r.url).pathname.startsWith('/_next/') && !usados.has(r.url)) await c.delete(r);
    })().catch(() => {}),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (req.mode === 'navigate' && u.pathname === '/') e.respondWith(fetch(req).catch(() => caches.match('/')));
    else if (u.pathname.startsWith('/_next/static/'))
      e.respondWith(primeroGuardado(req, APP)); // tienen la versión en el nombre
    else if (u.pathname.startsWith('/datos/'))
      e.respondWith(primeroGuardado(req, LIBRERIAS)); // recorridos de metro y buses, con la fecha en el nombre
    else if (FIJOS.includes(u.pathname)) e.respondWith(primeroRed(req, APP));
  } else if (u.hostname === 'unpkg.com') e.respondWith(primeroGuardado(req, LIBRERIAS));
  else if (HOSTS_DATOS.includes(u.hostname)) e.respondWith(primeroRed(req, DATOS));
  // el resto (API, mapas, Supabase) va directo a la red
});
async function primeroGuardado(req, caja) {
  return (await caches.match(req)) || guardar(req, await fetch(req), caja);
}
async function primeroRed(req, caja) {
  try {
    return await guardar(req, await fetch(req), caja);
  } catch (error) {
    const r = await caches.match(req);
    if (r) return r;
    throw error;
  }
}
async function guardar(req, res, caja) {
  if (res.ok) await (await caches.open(caja)).put(req, res.clone());
  return res;
}

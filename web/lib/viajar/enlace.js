/* Enlaces de Google Maps → qué lugar es y dónde queda.
   Sin pedidos ni estado propio: lo usan el buscador de lugares, la ruta /api/enlace y las pruebas.
   El enlace de «Compartir» es corto y no dice nada por sí mismo: el navegador no puede ver adónde lleva, así que lo abre
   el servidor y devuelve el largo. Desde la compu, el largo trae el nombre y el punto; desde el celular puede traer el
   nombre y la dirección, sin el punto. */
import { partirDireccion } from './ubicar.js';

const NUM = '(-?\\d{1,3}\\.\\d+)',
  PAR = new RegExp(`^\\(?(?:loc:)?${NUM}\\s*[,; ]\\s*${NUM}\\)?$`),
  GMS = /^(\d+)°(\d+)['′]([\d.]+)["″]\s*([NS])[ ,]+(\d+)°(\d+)['′]([\d.]+)["″]\s*([EWO])$/i,
  ENLACE =
    /(?:https?:\/\/)?(?:maps\.app\.goo\.gl\/|goo\.gl\/|share\.google\/|g\.co\/|maps\.google\.[a-z.]{2,6}\/|(?:www\.)?google\.[a-z.]{2,6}\/)\S+/i;

const valido = (a, b) => (Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: +(+a).toFixed(6), lon: +(+b).toFixed(6) } : null);
// «−24.7892, −65.4103» o «24°47'21.1"S 65°24'37.1"W»
function deNumeros(tx) {
  const s = (tx || '').trim(),
    m = s.match(PAR);
  if (m) return valido(m[1], m[2]);
  const g = s.match(GMS);
  if (!g) return null;
  const v = (a, b, c, z) => (+a + b / 60 + c / 3600) * (/[SWO]/i.test(z) ? -1 : 1);
  return valido(v(g[1], g[2], g[3], g[4]), v(g[5], g[6], g[7], g[8]));
}
const leible = (s) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' ')).replace(/\s+/g, ' ').trim();
  } catch {
    return s;
  }
};
const aUrl = (s) => {
  try {
    return new URL(/^https?:/i.test(s) ? s : 'https://' + s);
  } catch {
    return null;
  }
};
const CORTO = /^(maps\.app\.goo\.gl|goo\.gl|share\.google|g\.co)$/;
const esCorto = (u) => CORTO.test(u.hostname) || /^\/share\.google/.test(u.pathname);
/** Lo único que abre el servidor: los enlaces cortos de Google y los pasos intermedios de su propio sitio. */
const seAbre = (u) =>
  u.protocol === 'https:' &&
  !u.port &&
  !u.username &&
  !u.password &&
  (CORTO.test(u.hostname) || /^(www|maps)\.google\.com$/.test(u.hostname));

// «Museo Larco, Av. Simón Bolívar 1515, Pueblo Libre» → el nombre y la dirección. Con el punto en el enlace, Google pone una
// sola de las dos cosas: sin una calle con número, es un nombre aunque tenga comas.
function nombreYDir(tx, conPunto) {
  if (!tx || deNumeros(tx)) return { nombre: '', dir: '' };
  const d = partirDireccion(tx);
  if (!tx.includes(',') || (conPunto && !d.calle)) return { nombre: tx, dir: '' };
  if (!d.nombre) return { nombre: '', dir: d.limpia };
  return { nombre: d.nombre, dir: d.limpia.slice(d.nombre.length).replace(/^[, ]+/, '') };
}
function deLargo(u) {
  const q = ['q', 'query', 'destination', 'daddr', 'll'].map((k) => u.searchParams.get(k)).find(Boolean) || '',
    partes = u.pathname.split('/').filter(Boolean),
    datos = leible(u.pathname + u.search),
    todos = (re) => [...datos.matchAll(new RegExp(re, 'g'))].at(-1);
  if (!/^maps\./.test(u.hostname) && partes[0] !== 'maps') {
    // un resultado del buscador de Google: solo sirve lo que se buscó
    return partes[0] === 'search' && q ? { nombre: q.trim(), dir: '' } : { vacio: true };
  }
  const tipo = partes[1] || '',
    trozos = partes.slice(2).filter((x) => !/^(@|data=|am=)/.test(x)),
    tx = leible((tipo === 'dir' ? trozos.at(-1) : /^(place|search)$/.test(tipo) && trozos[0]) || '') || q.trim();
  let p = null;
  if (tipo === 'dir') {
    const m = todos(`!1d${NUM}!2d${NUM}`); // un recorrido: interesa el destino, que es el último
    p = m && valido(m[2], m[1]);
  } else {
    const m = todos(`!3d${NUM}!4d${NUM}`) || (tipo === 'search' && tx ? null : datos.match(new RegExp(`@${NUM},${NUM}`)));
    p = m && valido(m[1], m[2]);
  }
  p = deNumeros(tx) || deNumeros(q) || p;
  if (!p && !tx) return { vacio: true };
  return { ...p, ...nombreYDir(tx, !!p) };
}

/** Lo que pegaron: null si no es de Google Maps. Si lo es, `enlace` va en true y trae lo que se sepa:
    {corto, url, resto} si hay que abrirlo · {lat, lon, nombre, dir} · {nombre, dir} sin el punto · {vacio}.
    Los números sueltos devuelven {lat, lon}. */
function deGoogle(tx) {
  const m = (tx || '').match(ENLACE);
  if (!m) return deNumeros(tx);
  const u = aUrl(m[0].replace(/[),.;»"']+$/, ''));
  if (!u) return null;
  if (!esCorto(u)) return { enlace: true, ...deLargo(u) };
  u.protocol = 'https:';
  const resto = tx
    .replace(m[0], ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[ ,;:·-]+|[ ,;:·-]+$/g, '');
  return { enlace: true, corto: true, url: u.href, resto };
}
/** Desde el celular a veces se copia el nombre y la dirección junto con el enlace: completan lo que el enlace no diga. */
function conTexto(g, resto) {
  if (!resto) return g;
  const x = nombreYDir(resto, false);
  return { ...g, nombre: g.nombre || x.nombre, dir: g.dir || x.dir };
}

export { conTexto, deGoogle, seAbre };

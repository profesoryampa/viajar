/* Preparar el viaje para usarlo sin internet: calles principales de cada ciudad, clima, traslados y cotizaciones. */
import * as L from 'leaflet';
import { cityList } from './calculos';
import { map } from './ciudad';
import { climaHistorico, geocode, weather } from './clima';
import { URBANO, misma } from './conexiones';
import { refreshRates } from './cotizaciones';
import { avisar } from './dialogos';
import { Docs } from './docs';
import { $, S, h, save, trip } from './estado';
import { hoy } from './fechas';
import { conGuia, guardarRed } from './guia';
import { Pasaje } from './pasaje';
import { Traslados } from './traslados';
import { globo, sinT, viajes } from './uso';
import { globoMapa, icono, lugaresEn } from './visitas';
import { itemTitle, render } from './vistas';

const Mapas = (() => {
  let db = null;
  const mem = new Map();
  const abrir = () =>
    db ||
    (db = new Promise((ok, mal) => {
      const r = indexedDB.open('viajar-mapas', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('m', { keyPath: 'k' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    }).catch((e) => {
      db = null;
      throw e;
    }));
  const op = async (modo, f) => {
    const d = await abrir();
    return new Promise((ok, mal) => {
      const t = d.transaction('m', modo),
        r = f(t.objectStore('m'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => mal(t.error);
    });
  };
  const clave = (c) => sinT(Pasaje.canon(c));
  return {
    clave,
    tiene: (c) => mem.has(clave(c)),
    get: (c) => mem.get(clave(c)),
    async cargar() {
      for (const x of await op('readonly', (s) => s.getAll())) mem.set(x.k, x);
    },
    // Datos de OpenStreetMap (ODbL) por Overpass: solo avenidas y calles principales, a 3,5 km del centro
    async bajar(c, g) {
      const q = `[out:json][timeout:20];way(around:3500,${g.lat},${g.lon})[highway~"^(motorway|trunk|primary|secondary|tertiary)$"];out geom qt;`;
      let j;
      for (let i = 0; ; i++) {
        const a = new AbortController(),
          k = setTimeout(() => a.abort(), 25000);
        try {
          const r = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST',
            body: new URLSearchParams({ data: q }),
            signal: a.signal,
          });
          if (!r.ok) throw new Error(r.status);
          j = await r.json();
          break;
        } catch (e) {
          if (i) throw e;
          await new Promise((r) => setTimeout(r, 4000));
        } finally {
          clearTimeout(k);
        }
      }
      if (!j.elements || !j.elements.length) throw new Error('vacio');
      const l = { g: [], c: [] };
      for (const w of j.elements) {
        let u = null;
        const p = [];
        (w.geometry || []).forEach((n, i, z) => {
          if (!u || i === z.length - 1 || Math.abs(n.lat - u.lat) + Math.abs(n.lon - u.lon) > 0.00015) {
            p.push([+n.lat.toFixed(5), +n.lon.toFixed(5)]);
            u = n;
          }
        });
        if (p.length > 1) l[/tertiary/.test(w.tags.highway) ? 'c' : 'g'].push(p);
      }
      const x = { k: clave(c), l, t: Date.now() };
      await op('readwrite', (s) => s.put(x));
      mem.set(x.k, x);
    },
  };
})();
// Capas propias del mapa de una ciudad: estaciones, hospedaje y calles guardadas
async function capasCiudad(t, c, g, m) {
  const pin = (la, lo, ic, html) =>
    L.marker([la, lo], { icon: L.divIcon({ className: 'pin', html: ic, iconSize: [30, 30] }) })
      .addTo(m)
      .bindPopup(html);
  const e = Traslados.EST[Pasaje.canon(c)] || {};
  Object.entries(e).forEach(([k, x]) => pin(x[1], x[2], k === 'avion' ? '✈️' : '🚌', h(x[0])));
  lugaresEn(t, c)
    .filter((x) => x.pos && !x.hecho)
    .forEach((x) => pin(x.pos.lat, x.pos.lon, icono(x), globoMapa(x)));
  const s = Mapas.get(c);
  if (s) {
    const calles = L.layerGroup([L.polyline(s.l.c, { color: '#8a94a0', weight: 1.5 }), L.polyline(s.l.g, { color: '#d97706', weight: 3 })]);
    m.attributionControl.addAttribution('Calles © OpenStreetMap');
    let puesto = false;
    const poner = () => {
      if (!puesto) {
        puesto = true;
        calles.addTo(m);
      }
    };
    if (!navigator.onLine) poner();
    m.eachLayer((x) => x.on && x.on('tileerror', poner));
  }
  for (const x of t.items.filter((x) => x.clase === 'hospedaje' && x.direccion && misma(x.ciudad, c))) {
    try {
      const l = await Traslados.donde(x, 'direccion', g);
      if (l && m === map) pin(l.lat, l.lon, '🛏️', h(x.direccion));
    } catch {}
  }
}
const ofi = (t) => (S.offline || {})[t.id];
let prepN = 0,
  prepTx = '';
async function prepararViaje(t) {
  if (prepTx) return;
  const n = ++prepN,
    cs = cityList(t),
    vs = viajes(t).filter((x) => x.hora && x.fecha >= hoy()),
    guia = cs.some(conGuia),
    tot = cs.length * 2 + vs.length + (guia ? 2 : 1);
  let i = 0;
  const fallo = [];
  const paso = async (tx, f) => {
    prepTx = `${++i} de ${tot} · ${tx}`;
    const e = $('#prepTx');
    if (e) {
      e.textContent = prepTx;
      $('#prepB').style.width = (i / tot) * 100 + '%';
    }
    try {
      await f();
    } catch {
      fallo.push(tx);
    }
  };
  render();
  await paso('Cotizaciones', async () => {
    if (!(await refreshRates())) throw 0;
  });
  for (const c of cs) {
    let g = null;
    await paso('Clima de ' + c, async () => {
      g = await geocode(c);
      if (!g) throw 0;
      await weather(g);
      if (t.desde) await climaHistorico(g, t);
    });
    await paso('Mapa de ' + c, async () => {
      if (!g) throw 0;
      if (!Mapas.tiene(c)) {
        await Mapas.bajar(c, g);
        await new Promise((r) => setTimeout(r, 1200));
      }
    });
  }
  if (guia) await paso('Metro y buses de Santiago', guardarRed);
  for (const it of vs)
    await paso(`Traslado en ${it.origen}`, async () => {
      if (!(await Traslados.calcular(t, it))) throw 0;
    });
  prepTx = '';
  S.offline = { ...S.offline, [t.id]: { t: Date.now(), fallo } };
  save();
  if (!$('#dlg').open) render();
  globo(
    fallo.length
      ? `Quedaron ${fallo.length} cosas sin guardar. Probá de nuevo en un rato.`
      : '✓ Listo: el viaje se puede usar sin internet.',
  );
}
function tabOffline(t) {
  const o = ofi(t),
    cs = cityList(t),
    mp = cs.filter((c) => Mapas.tiene(c)),
    d = o ? Math.floor((Date.now() - o.t) / 864e5) : null;
  const li = (ok, tx) => `<div class="fila"><span class="ico">${ok ? '✅' : '⬜'}</span><span class="grow">${tx}</span></div>`;
  const sinDoc = t.items.filter(
    (x) =>
      ((x.clase === 'tramo' && !URBANO.includes(x.tipo) && (x.hora || x.estado === 'pagado')) ||
        (x.clase === 'hospedaje' && (x.estado !== 'idea' || x.codigo))) &&
      (!x.fecha || (x.fechaFin || x.fecha) >= hoy()) &&
      !Docs.de(x.id).length,
  );
  return `<div class="colum"><div class="card"><div class="eti">En este dispositivo</div>
    ${li('serviceWorker' in navigator && !!navigator.serviceWorker.controller, 'La app abre sin internet')}${li(mp.length === cs.length && cs.length, `Mapa básico: ${mp.length} de ${cs.length} ciudades`)}${li(o && d < 3, o ? `Clima, cotizaciones y traslados: ${d === 0 ? 'de hoy' : d === 1 ? 'de ayer' : `de hace ${d} días`}` : 'Clima, cotizaciones y traslados')}
    ${o && o.fallo.length && !prepTx ? `<div class="alerta">⚠️ No se pudo guardar: ${h(o.fallo.join(', '))}</div>` : ''}
    ${prepTx ? `<div id="prepTx" class="small" role="status">${h(prepTx)}</div><div class="bar"><i id="prepB" style="width:4%"></i></div><p class="small mute">Dejá la app abierta: tarda uno o dos minutos.</p>` : `<button class="primary" style="margin-top:10px" data-a="preparar">⬇️ ${o ? 'Actualizar' : 'Preparar ahora'}</button>`}</div>
    <div class="card"><div class="eti">Pasajes y reservas sin guardar</div>${sinDoc.map((x) => `<button class="fila" data-a="docMas" data-id="${x.id}"><span class="grow">${itemTitle(x)}</span><span class="mute">📎 Guardar</span></button>`).join('') || '<p class="mute">Todo lo cargado tiene su archivo. 👌</p>'}</div></div>
    <p class="small mute">Hacelo con wifi, en cada celular o tablet que lleven, y repetilo uno o dos días antes de salir para tener el clima al día. Sin internet no se actualizan el clima ni los precios, y Uber y Google Maps no funcionan.</p>`;
}
const A_OFF = {
  preparar() {
    if (!navigator.onLine) {
      avisar('Hace falta internet', { texto: 'Conectate a una red para preparar el viaje y usarlo después sin conexión.', tipo: 'info' });
      return false;
    }
    prepararViaje(trip());
    return false;
  },
  dondeEstoy(d, b) {
    if (!map) {
      avisar('El mapa todavía no está listo', { texto: 'Esperá unos segundos y probá de nuevo.', tipo: 'info' });
      return false;
    }
    const tx = b.textContent;
    b.textContent = 'Buscando…';
    const fin = () => {
      b.textContent = tx;
    };
    map.once('locationfound', (e) => {
      fin();
      L.circleMarker(e.latlng, { radius: 9, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
        .addTo(map)
        .bindPopup('Están acá')
        .openPopup();
    });
    map.once('locationerror', () => {
      fin();
      avisar('No pude ubicarlos', { texto: 'Revisá que el GPS y el permiso de ubicación estén activados.' });
    });
    map.locate({ setView: true, maxZoom: 15, timeout: 15000, enableHighAccuracy: true });
    return false;
  },
};

export { A_OFF, Mapas, capasCiudad, tabOffline };

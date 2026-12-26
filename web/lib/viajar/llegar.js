/* «Cómo llegar» en la ficha de cada ciudad: busca los dos lugares, dibuja el recorrido en el mapa y dice
   distancia, tiempo y costo. En Santiago, los buses están en guia.js; en las demás ciudades solo los tiene
   Google Maps: para eso va el enlace. */
import * as L from 'leaflet';
import { nV } from './calculos';
import { map } from './ciudad';
import { geocode } from './clima';
import { misma } from './conexiones';
import { $, V, enc, h, trip } from './estado';
import { fmt } from './fechas';
import { enHoras } from './formularios';
import { conGuia, cuandoIr, guiar, guiasHtml, lugarGuia } from './guia';
import { achicarMapa } from './mapagrande';
import { LUGARES } from './micros';
import { Pasaje } from './pasaje';
import { Subte, avisoSubte, pasosSubte } from './subte';
import { ficha } from './transporte';
import { Traslados } from './traslados';
import { kmEntre } from './ubicar';
import { sinT, situacion } from './uso';
import { lugarDe, nombresEn, puntoDe } from './visitas';
import { render } from './vistas';

const MODOS = [
  ['transit', '🚇 En transporte público'],
  ['walking', '🚶 A pie'],
  ['driving', '🚕 En auto / Uber'],
];
let ult = null, // el último recorrido pedido: se vuelve a mostrar si la pantalla se redibuja
  capa = null,
  turno = 0;
const deAca = (t, c) => ult && ult.viaje === t.id && ult.c === c;
const hospedajes = (t, c) => t.items.filter((x) => x.clase === 'hospedaje' && x.direccion && misma(x.ciudad, c));

/* ---- Encontrar el lugar ---- */
// Lo conocido va primero, porque la ubicación es exacta; lo demás se busca en el mapa alrededor de la ciudad
async function ubicar(t, c, g, tx) {
  const v = lugarDe(t, c, tx);
  if (v && v.pos) return puntoDe(v);
  if (v) {
    const l = await Traslados.lugar(v.direccion || v.nombre, g);
    if (l) return { txt: v.nombre, ...l, aprox: true };
  }
  const b = sinT(tx).replace(/^(el|la) /, ''),
    e = Traslados.EST[Pasaje.canon(c)] || {},
    tipo = /^aeropuerto( de .*)?$/.test(b)
      ? 'avion'
      : /^(terminal|rodoviario|terrapuerto)( de (omnibus|buses|micros))?$/.test(b)
        ? 'bus'
        : '',
    x = Object.values(e).find((l) => sinT(l[0]) === sinT(tx)) || e[tipo],
    ae = x && x === e.avion && (await lugarGuia(c, 'aeropuerto'));
  if (ae) return ae;
  if (x) return { txt: x[0], lat: x[1], lon: x[2] };
  if (/^(centro|zona centrica)( de .*)?$/.test(b) || b === sinT(c)) return { txt: 'Centro de ' + c, lat: g.lat, lon: g.lon };
  const hs = hospedajes(t, c).find((i) => sinT(i.direccion) === sinT(tx));
  if (hs) {
    const l = await Traslados.donde(hs, 'direccion', g);
    return l && { txt: hs.direccion, ...l, aprox: !hs.direccionPos };
  }
  const gu = await lugarGuia(c, tx);
  if (gu) return gu;
  const s = Subte.de(c) && Subte.punto(c, tx);
  if (s) return s;
  const l = tipo ? await Traslados.estacion(c, tipo, false, g) : await Traslados.lugar(tx, g);
  return l && { txt: tx, ...l, aprox: true };
}

/* ---- Calcular el recorrido ---- */
const SERVICIO = {
  driving: ['https://router.project-osrm.org/route/v1/driving/', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'],
  walking: ['https://routing.openstreetmap.de/routed-foot/route/v1/foot/'],
};
const hechos = new Map();
async function trazar(a, b, modo) {
  const k = [modo, a.lat, a.lon, b.lat, b.lon].join();
  if (hechos.has(k)) return hechos.get(k);
  let error;
  for (const s of SERVICIO[modo]) {
    try {
      const j = await Traslados.pedir(`${s}${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`),
        r = j.routes && j.routes[0];
      if (!r) return null;
      const x = { km: r.distance / 1000, min: r.duration / 60, linea: r.geometry.coordinates.map(([lo, la]) => [la, lo]) };
      hechos.set(k, x);
      return x;
    } catch (e) {
      error = e;
    }
  }
  throw error;
}

/* ---- Mostrarlo ---- */
const enKm = (k) =>
  k < 1 ? `${Math.max(50, Math.round((k * 1000) / 50) * 50)} m` : `${k.toLocaleString('es-AR', { maximumFractionDigits: 1 })} km`;
const conCiudad = (tx, c) => (sinT(tx).includes(sinT(c)) ? tx : `${tx}, ${c}`);
const exacto = (x) => (x && !x.aprox ? x.google || x.txt.replace(/^.* \(metro (.*)\)$/, 'Metro $1') : '');
// Con los nombres Google encuentra mejores combinaciones que con las coordenadas
const google = (u, tx, cls = 'small') =>
  `<a class="${cls}" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${enc(conCiudad(exacto(u.A) || u.de, u.c))}&destination=${enc(conCiudad(exacto(u.B) || u.a, u.c))}&travelmode=${u.modo}">${tx} ↗</a>`;
const nota = (u) =>
  u.A.aprox || u.B.aprox
    ? '<div class="small mute">La ubicación es aproximada: miren en el mapa que los dos puntos estén donde esperan.</div>'
    : '';
async function enPublico(t, u) {
  if (conGuia(u.c)) {
    const x = await guiar(t, u);
    if (x) return `${x}${nota(u)}${google(u, 'Comparar con Google Maps')}`;
  }
  const durante = situacion(t).etapa === 'durante',
    // antes de viajar, la hora de este momento no dice nada: se calcula para una mañana hábil
    v = Subte.de(u.c) && Subte.viaje(u.c, u.A, u.B, durante ? undefined : new Date(2027, 0, 13, 11)),
    n = nV(t);
  if (v && v.T) {
    u.linea = [u.A, ...v.T.flatMap((x) => [x.de, x.a]), u.B].map((p) => [p.lat, p.lon]);
    u.cortes = true;
    return `${u.fuera ? `<div class="small">Para esa fecha no tengo los buses (${h(u.fuera)}): este es el camino solo en metro.</div>` : ''}<div>🚇 Unos <b>${enHoras(v.min)}</b> · <b>${fmt(v.costo * n, v.mon)}</b>${n > 1 ? ` los ${n}` : ''}</div>${pasosSubte(v)}${avisoSubte(v)}${nota(u)}${google(u, 'Ver también los buses en Google Maps')}`;
  }
  const f = ficha(u.c);
  return `<div>🚌 Son <b>${enKm(kmEntre(u.A, u.B))}</b> en línea recta. Qué colectivo tomar, dónde subir y a qué hora pasa está en Google Maps.</div>
    ${f ? `<div class="small"><b>Cómo se paga:</b> ${h(f.pago)}</div>` : ''}${nota(u)}<div class="row">${google(u, 'Ver colectivos y horarios en Google Maps', 'btn')}</div>`;
}
async function calcular(t, u, g) {
  if (u.modo === 'transit') return enPublico(t, u);
  const r = await trazar(u.A, u.B, u.modo);
  if (!r) return `<div class="neg">No encontré un camino entre esos dos lugares.</div>${nota(u)}${google(u, 'Probar en Google Maps')}`;
  u.linea = r.linea;
  if (u.modo === 'walking')
    return `<div>🚶 <b>${enHoras(Math.max(1, Math.round(r.min)))}</b> a pie · ${enKm(r.km)}</div>${r.min > 45 ? '<div class="small">Es largo, y más con equipaje: miren el transporte público.</div>' : ''}${nota(u)}${google(u, 'Abrir en Google Maps')}`;
  const x = Traslados.enAuto(u.c, sinT(g.pais), r);
  return `<div>🚕 Unos <b>${enHoras(x.min)}</b> · ${enKm(r.km)}</div><div>Uber o taxi: entre <b>${fmt(x.cmin, x.mon)}</b> y <b>${fmt(x.cmax, x.mon)}</b> <span class="mute small">(estimado, por auto)</span></div>${nota(u)}${google(u, 'Abrir en Google Maps')}`;
}
function pintar() {
  if (capa) capa.remove();
  capa = null;
  const t = trip();
  if (!map || !t || !deAca(t, V.city) || !ult.A || !ult.B) return;
  const p = [ult.A, ult.B].map((x) => [x.lat, x.lon]);
  capa = L.featureGroup([
    ...(ult.tramos || []).flatMap((x) => [
      L.polyline(x.p, { color: '#fff', weight: x.color ? 9 : 7, opacity: 0.9 }),
      L.polyline(x.p, x.color ? { color: x.color, weight: 5 } : { color: '#2563eb', weight: 4, dashArray: '2 8' }),
    ]),
    ...(ult.linea
      ? [
          L.polyline(ult.linea, { color: '#fff', weight: 9, opacity: 0.9 }),
          L.polyline(ult.linea, { color: '#2563eb', weight: 5, dashArray: ult.cortes ? '2 10' : null }),
        ]
      : []),
    ...p.map((x, i) =>
      L.marker(x, { icon: L.divIcon({ className: 'pin ab', html: 'AB'[i], iconSize: [30, 30] }), zIndexOffset: 1000 }).bindPopup(
        h([ult.A, ult.B][i].txt),
      ),
    ),
  ]).addTo(map);
  map.fitBounds(capa.getBounds(), { padding: [40, 40], maxZoom: 16 });
}
const actual = () => ult;
const poner = (u) => {
  turno++; // si había una búsqueda en curso, ya no se muestra
  ult = u;
};
function mostrar(u, html) {
  u.html = html;
  const o = $('#rOut');
  if (o && deAca(trip() || {}, V.city)) o.innerHTML = html;
}
async function buscar(t, u) {
  const n = ++turno,
    sigo = () => n === turno;
  mostrar(u, '<p class="mute">Buscando el recorrido…</p>');
  pintar(); // saca el recorrido anterior
  let html;
  try {
    const g = await geocode(u.c);
    if (!g) throw new Error('ciudad');
    u.A = await ubicar(t, u.c, g, u.de);
    u.B = await ubicar(t, u.c, g, u.a);
    if (!sigo()) return;
    if (!u.A || !u.B)
      html = `<div class="neg">No encontré «${h(u.A ? u.a : u.de)}» en ${h(u.c)}. Prueben con calle y número, o elijan un lugar de la lista.</div>${google(u, 'Buscarlo en Google Maps')}`;
    else if (kmEntre(u.A, u.B) < 0.05) html = '<div>Es el mismo lugar.</div>';
    else html = await calcular(t, u, g);
  } catch {
    html = `<div class="neg">No pude calcular el recorrido: no hay conexión o el servicio está ocupado. Prueben de nuevo en un rato.</div>${google(u, 'Abrir en Google Maps')}`;
  }
  if (!sigo()) return;
  mostrar(u, html);
  pintar();
}
function llegarHtml(t, c) {
  const u = deAca(t, c) ? ult : { de: '', a: '', modo: 'transit', html: '' },
    e = Object.values(Traslados.EST[Pasaje.canon(c)] || {}).map((x) => x[0]),
    r = Subte.de(c),
    l = [
      ...new Set([
        ...nombresEn(t, c),
        ...(e.length ? e : ['Aeropuerto', 'Terminal de ómnibus']),
        ...hospedajes(t, c).map((x) => x.direccion),
        'Centro de ' + c,
        ...(conGuia(c) ? [...LUGARES.map((x) => x[0]), 'Providencia', 'Las Condes', 'Barrio Italia', 'Quilicura'] : []),
        ...(r ? r.lug.map((x) => x[0]) : []),
        ...(conGuia(c) ? r.nodos.map((x) => 'Metro ' + x.n) : []),
      ]),
    ];
  return `<div class="card" data-bl="llegar"><h3>Cómo llegar</h3>
    <div class="f2"><div><label for="rDesde">Desde</label><input id="rDesde" list="rL" autocomplete="off" value="${h(u.de)}" placeholder="Ej. aeropuerto, terminal, hostel"></div><div><label for="rHasta">Hasta</label><input id="rHasta" list="rL" autocomplete="off" value="${h(u.a)}" placeholder="Ej. centro, museo, calle y número"></div></div>
    <datalist id="rL">${l.map((x) => `<option value="${h(x)}"></option>`).join('')}</datalist>
    ${conGuia(c) ? `<div style="margin-top:8px"><label for="rCuando">Cuándo salen</label><input id="rCuando" type="datetime-local" value="${h(u.cuando || cuandoIr(t, c))}"></div>` : ''}
    <div class="row" style="margin-top:8px">${MODOS.map(([k, tx]) => `<button class="${k === u.modo ? 'primary' : ''}" data-a="ruta" data-id="${k}">${tx}</button>`).join('')}</div>
    <div id="rOut" role="status">${u.html}</div>${conGuia(c) ? guiasHtml(t, c) : ''}
    <div id="map"></div><button style="margin-top:8px" data-a="dondeEstoy">📍 ¿Dónde estoy?</button><div class="small mute" style="margin-top:6px">El mapa muestra líneas de subte, tren y bus.</div></div>`;
}
// De dónde salen si no lo dicen: del hospedaje de ese día, o del centro
function salida(t, c, f) {
  const hs = hospedajes(t, c),
    x = hs.find((i) => f && i.fecha && i.fecha <= f && (i.fechaFin || i.fecha) >= f) || hs[0];
  return x ? x.direccion : 'Centro de ' + c;
}
/** Abre «Cómo llegar» en la ciudad con el destino ya puesto y calcula el recorrido. */
function irA(t, c, a, cuando = '') {
  const sigue = deAca(t, c) && ult.de && sinT(ult.de) !== sinT(a), // si ya eligieron desde dónde, se respeta
    u = {
      viaje: t.id,
      c,
      de: sigue ? ult.de : salida(t, c, (cuando || cuandoIr(t, c)).slice(0, 10)),
      a,
      modo: (ult && ult.modo) || 'transit',
      html: '',
      cuando,
    };
  poner(u);
  achicarMapa();
  if (V.view === 'trip' && V.tab === 'ciudades' && V.city === c && $('#rDesde')) {
    // ya están en la ficha: se completa el formulario sin volver a dibujar el mapa
    $('#rDesde').value = u.de;
    $('#rHasta').value = a;
    if ($('#rCuando')) $('#rCuando').value = cuando || cuandoIr(t, c);
    document.querySelectorAll('[data-a=ruta]').forEach((b) => b.classList.toggle('primary', b.dataset.id === u.modo));
  } else {
    Object.assign(V, { view: 'trip', tab: 'ciudades', city: c });
    render();
  }
  const e = document.querySelector('[data-bl="llegar"]');
  if (e) e.scrollIntoView({ block: 'start' });
  buscar(t, u);
}
const A_LLEGAR = {
  ruta(d) {
    const t = trip(),
      de = $('#rDesde').value.trim(),
      a = $('#rHasta').value.trim();
    document.querySelectorAll('[data-a=ruta]').forEach((b) => b.classList.toggle('primary', b.dataset.id === d.id));
    ult = { viaje: t.id, c: V.city, de, a, modo: d.id, html: '', cuando: ($('#rCuando') || {}).value || '' };
    if (!de || !a) {
      turno++;
      mostrar(ult, '<div class="neg">Escriban desde dónde salen y hasta dónde van.</div>');
      pintar();
    } else buscar(t, ult);
    return false;
  },
  rutaDar() {
    const a = $('#rDesde'),
      b = $('#rHasta');
    [a.value, b.value] = [b.value, a.value];
    return A_LLEGAR.ruta({ id: 'transit' });
  },
};

export { A_LLEGAR, actual, enKm, irA, llegarHtml, mostrar, pintar, poner };

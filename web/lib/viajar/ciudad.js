import * as L from 'leaflet';
import { cityList, cuandoGasto, sorted, totals } from './calculos';
import { chkHoraAviso, fDia, nuevaTanda, tandaActual, trasHtml } from './checkin';
import { WX, climaHistorico, geocode, weather } from './clima';
import { URBANO } from './conexiones';
import { CONSEJOS, PREPARAR } from './consejos';
import { conv } from './cotizaciones';
import { sigueOtroDia } from './escalas';
import { $, V, enc, h, save, trip } from './estado';
import { fDate, fLong, fmt, hoy } from './fechas';
import { enHoras } from './formularios';
import { fronDe, fronFaltan, fronFechas } from './fronteras';
import { loadHosp } from './hospedaje';
import { PIN } from './marcador';
import { capasCiudad } from './offline';
import { formaTx, formasHtml } from './pagos';
import { Pasaje } from './pasaje';
import { escala } from './recorrido';
import { aReal, icsZ } from './revisor';
import { subteCiudad } from './subte';
import { ficha } from './transporte';
import { Traslados } from './traslados';
import { paisDe } from './uso';
import { loadEq } from './valijas';
import { itemCard, render } from './vistas';

/* ============ Consejos ============ */
function lugaresDe(t) {
  const sin = (s) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const cs = cityList(t),
    lug = new Set(cs.flatMap((c) => [sin(c), sin(Pasaje.canon(c)), paisDe(c)]));
  if ([...lug].some((x) => /^santiago/.test(x))) lug.add('chile');
  return lug;
}
const listaPrep = (t, lug = lugaresDe(t)) => PREPARAR.filter((x) => !x[2] || lug.has(x[2]));
function consejosHtml(t) {
  const lug = t ? lugaresDe(t) : new Set();
  const va = (ps) => !t || !ps.length || ps.some((p) => lug.has(p)),
    cruce = !t || (lug.has('arica') && lug.has('tacna'));
  const ver = CONSEJOS.filter(([k, , ps]) => (k === 'arica' ? cruce : va(ps)));
  let lista = '';
  if (t) {
    const l = listaPrep(t, lug),
      ch = t.prep || {},
      f = l.filter((x) => !ch[x[0]]).length;
    const vs = t.items.filter((i) => i.clase === 'tramo' && i.tipo === 'avion' && (!i.fecha || i.fecha >= hoy()) && !i.eq).length;
    lista = `<div class="card lista"><h2>✅ Antes de salir</h2><div class="small mute">${f ? `Faltan ${f} de ${l.length}.` : '¡Todo listo!'}${vs ? ` Hay ${vs} vuelo${vs > 1 ? 's' : ''} con el equipaje sin confirmar: revisalo en Itinerario.` : ''}</div>
      ${l.map(([k, x]) => `<label><input type="checkbox" data-prep="${k}" ${ch[k] ? 'checked' : ''}><span class="${ch[k] ? 'ok' : ''}">${x}</span></label>`).join('')}</div>`;
  }
  return `${t ? lista : '<p class="mute">Lo principal para un viaje gasolero. Dentro de cada viaje, la pestaña Consejos muestra solo lo que corresponde a su recorrido.</p>'}
    <div class="colum">${ver.map(([k, ti, , l]) => `<details class="card cons" data-k="${k}"><summary>${ti}</summary><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></details>`).join('')}</div>
    <p class="small mute">Revisado en diciembre de 2026. Las reglas de fronteras y aerolíneas cambian: confirmen antes de salir en <a href="https://www.cancilleria.gob.ar/es/recomendaciones-turistas-paises-limitrofes-verano-2026" target="_blank" rel="noopener">Cancillería ↗</a>, <a href="https://www.sag.gob.cl/ambitos-de-accion/declaracion-jurada-sag-de-ingreso-chile" target="_blank" rel="noopener">SAG Chile ↗</a>, <a href="https://www.gob.pe/migraciones" target="_blank" rel="noopener">Migraciones Perú ↗</a> y <a href="https://arca.gob.ar/viajeros/ayuda/franquicia.asp" target="_blank" rel="noopener">Aduana argentina ↗</a>.</p>`;
}
document.addEventListener('change', (e) => {
  const k = e.target.dataset && e.target.dataset.prep,
    t = k && trip();
  if (!t) return;
  const ab = [...document.querySelectorAll('.cons[open]')].map((x) => x.dataset.k);
  t.prep = { ...t.prep, [k]: e.target.checked };
  save();
  render();
  ab.forEach((x) => {
    const d = document.querySelector(`.cons[data-k="${x}"]`);
    if (d) d.open = true;
  });
});
async function loadTras(t) {
  const n = nuevaTanda();
  loadEq(t);
  loadHosp(t);
  for (const it of sorted(t.items)) {
    const d = () => document.querySelector(`[data-tras="${it.id}"]`);
    if (!d()) continue;
    d().innerHTML = '<span class="mute small">🚕 Calculando cómo llegar…</span>';
  }
  for (const it of sorted(t.items)) {
    if (!tandaActual(n)) return;
    const el = () => document.querySelector(`[data-tras="${it.id}"]`);
    if (!el()) continue;
    let html;
    try {
      html = trasHtml(t, it, await Traslados.calcular(t, it));
    } catch {
      html =
        '<span class="mute small">🚕 Sin conexión o servicio ocupado: no pude calcular el traslado. Volvé a abrir el itinerario para reintentar.</span>';
    }
    if (tandaActual(n) && el()) el().innerHTML = html;
  }
}
// Archivo de calendario con todos los avisos: apertura de check-in y hora de salir
async function recordatorios(t) {
  const ev = [],
    x = (s) =>
      String(s)
        .replace(/([,;\\])/g, '\\$1')
        .replace(/\n/g, '\\n');
  const add = (id, ini, tit, det, al) =>
    ev.push(
      'BEGIN:VEVENT',
      `UID:${id}@viajar`,
      `DTSTAMP:${icsZ(new Date())}`,
      `DTSTART:${icsZ(ini)}`,
      `DTEND:${icsZ(new Date(+ini + 18e5))}`,
      `SUMMARY:${x(tit)}`,
      `DESCRIPTION:${x(det)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${x(tit)}`,
      `TRIGGER:-PT${al}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  for (const it of sorted(t.items)) {
    if (it.clase !== 'tramo' || URBANO.includes(it.tipo) || !it.fecha || it.fecha < hoy()) continue;
    const fr = fronFechas(it);
    if (fr && !fr.ya && fronFaltan(t, it).length)
      add(
        it.id + '-f',
        new Date(fr.abre + 'T10:00:00'),
        `Hacer la declaración para entrar a ${fronDe(it).n}`,
        `${fronDe(it).form.url} Una por cada mayor de 18 años. Fecha de llegada: ${fDate(fr.dia)}`,
        0,
      );
    const c = Traslados.checkin(it);
    if (c && !c.hecho && !c.abierto)
      add(
        it.id + '-c',
        aReal(chkHoraAviso(c), it.origen),
        `Hacer check-in ${it.origen} → ${it.destino}`,
        `${it.notas || ''} Vuelo ${fDia(c.vuelo)} ${it.hora || ''}`,
        0,
      );
    if (it.hora) {
      let p = null;
      try {
        p = await Traslados.calcular(t, it);
      } catch {}
      if (p && p.salir && !p.pegado)
        add(
          it.id + '-s',
          aReal(p.salir, it.origen),
          `Salir hacia ${p.est.txt}`,
          `${it.origen} → ${it.destino} a las ${it.hora}. Unos ${enHoras(p.min)} en auto desde ${p.desde.txt}. ${it.notas || ''}`,
          60,
        );
    }
  }
  return ev.length ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Viajar gasolero//ES', ...ev, 'END:VCALENDAR'].join('\r\n') : null;
}
function tabItin(t) {
  let last = null;
  const f = hoy(),
    its = sorted(t.items),
    pas = its.filter((it) => it.fecha && (it.fechaFin || it.fecha) < f),
    sig = its.filter((it) => !pas.includes(it));
  const lista = (l) => {
    last = null;
    return l
      .map((it) => {
        const d = it.fecha || '';
        const head = d !== last ? `<div class="day">${d === f ? 'Hoy · ' : ''}${d ? fLong(d) : 'Sin fecha'}</div>` : '';
        last = d;
        const mas = sigueOtroDia(it)
          .map((x) => {
            last = x.f;
            return `<div class="day">${x.f === f ? 'Hoy · ' : ''}${fLong(x.f)}</div>${x.html}`;
          })
          .join('');
        return head + itemCard(t, it) + mas + escala(t, it);
      })
      .join('');
  };
  return `${its.length ? '<button style="float:right" data-a="pdf">📄 Descargar PDF</button>' : ''}<details class="agr"><summary>+ Agregar</summary><div class="row"><button data-a="addItem" data-id="tramo">🚌 Tramo</button><button data-a="addItem" data-id="hospedaje">🛏️ Hospedaje</button><button data-a="addItem" data-id="actividad">🎟️ Actividad</button></div></details>
  ${pas.length ? `<button class="fila" style="border:0" data-a="pasados"><span class="grow mute">${V.pas ? 'Ocultar' : 'Ver'} lo que ya pasó (${pas.length})</span><span class="mute">${V.pas ? '▴' : '▾'}</span></button>${V.pas ? lista(pas) : ''}` : ''}
  ${lista(sig) || (pas.length ? '' : '<div class="card empty" style="margin-top:12px">Cargá un tramo (vuelo, bus, tren…), un hospedaje o una actividad.<br>En cada uno podés anotar varias opciones de precio y elegir la mejor.</div>')}`;
}
function tabGastos(t) {
  const rows = t.gastos
    .slice()
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    .map((g) => {
      const b = conv(g.monto, g.moneda, t.moneda);
      return `<tr><td class="small mute">${fDate(g.fecha)}</td><td>${h(g.desc || g.cat)}<div class="small mute">${h(g.cat)}${g.forma ? ' · ' + formaTx(g.forma) : ''}${g.pagoPor ? ' · pagó ' + h(g.pagoPor) : ''}${cuandoGasto(t, g) === 'antes' ? ' · antes del viaje' : ''}</div></td>
    <td class="n">${fmt(g.monto, g.moneda)}${g.moneda !== t.moneda && b != null ? `<div class="small mute">≈ ${fmt(b, t.moneda)}</div>` : ''}</td>
    <td class="n"><button class="ghost" data-a="editGasto" data-id="${g.id}">✎</button><button class="ghost danger" data-a="delGasto" data-id="${g.id}">✕</button></td></tr>`;
    })
    .join('');
  let bal = '';
  if (t.viajeros.length > 1) {
    const net = Object.fromEntries(t.viajeros.map((v) => [v, 0]));
    let hay = false;
    for (const g of t.gastos) {
      const b = conv(g.monto, g.moneda, t.moneda);
      if (b == null || !(g.pagoPor in net)) continue;
      hay = true;
      net[g.pagoPor] += b;
      t.viajeros.forEach((v) => (net[v] -= b / t.viajeros.length));
    }
    if (hay)
      bal = `<div class="card"><h3>Cuentas claras</h3><div class="small mute" style="margin-bottom:6px">Cada gasto se reparte en partes iguales entre los viajeros.</div><table>${Object.entries(
        net,
      )
        .map(
          ([v, x]) =>
            `<tr><td>${h(v)}</td><td class="n ${x >= 0 ? 'pos' : 'neg'}">${Math.abs(x) < 1 ? 'está al día' : (x > 0 ? 'le deben ' : 'debe ') + fmt(Math.abs(x), t.moneda)}</td></tr>`,
        )
        .join('')}</table></div>`;
  }
  const T = totals(t);
  return `<div class="row"><span class="mute small">Subte, Uber, comidas, entradas… lo del día a día.</span><b class="right">${fmt(T.gast, t.moneda)}</b></div>
  <div class="small mute" style="margin-top:6px">Los gastos con fecha anterior a la salida cuentan como «antes del viaje»; el resto, como gasto del viaje.</div>
  <div style="height:12px"></div>${formasHtml(t)}${bal}
  ${rows ? `<div class="card"><table>${rows}</table></div>` : '<div class="card empty">Todavía no anotaste gastos.</div>'}`;
}
function tabCiudades(t) {
  const cs = cityList(t);
  if (!cs.includes(V.city)) V.city = cs[0] || null;
  const chips = `<div class="chips">${cs.map((c) => `<button data-a="city" data-id="${h(c)}" class="${c === V.city ? 'on' : ''}">${h(c)}</button>`).join('')}<button data-a="addCity">+ Ciudad</button></div>`;
  if (!V.city)
    return (
      chips +
      '<div class="card empty">Las ciudades aparecen solas cuando cargás tramos y hospedajes. También podés agregar una a mano.</div>'
    );
  const c = V.city,
    f = ficha(c),
    nota = (t.notasCiudad || {})[c.toLowerCase()] || '';
  return (
    chips +
    `<div class="grid2">
  <div class="card" data-bl="clima"><h3>Clima en ${h(c)}</h3><div id="clima" class="mute">Cargando…</div></div>
  <div class="card" data-bl="mover"><h3>Moverse y cómo se paga</h3>
    ${
      f
        ? `<p style="margin:0 0 6px"><b>Medios:</b> ${h(f.medios)}</p><p style="margin:0 0 6px"><b>Cómo se paga:</b> ${h(f.pago)}</p><p style="margin:0 0 6px"><b>Apps útiles:</b> ${h(f.apps)}</p><p class="small mute" style="margin:0 0 8px">Datos orientativos: confirmá al llegar, las tarifas y medios de pago cambian.</p>`
        : '<p class="mute" style="margin:0 0 8px">No tengo una ficha armada para esta ciudad. Usá los enlaces y anotá abajo lo que averigües (tarjeta, dónde se carga, precio del boleto).</p>'
    }
    <textarea rows="3" data-c="nota" placeholder="Mis notas: precio del boleto, dónde cargar la tarjeta, cuánto salió el Uber del aeropuerto…">${h(nota)}</textarea>
    <div class="links" style="margin-top:8px"><a href="https://moovitapp.com/" target="_blank" rel="noopener">Moovit ↗</a><a href="https://www.google.com/search?q=${enc('cómo pagar transporte público en ' + c)}" target="_blank" rel="noopener">Buscar cómo se paga ↗</a><a href="https://m.uber.com/" target="_blank" rel="noopener">Uber ↗</a><a href="https://cabify.com/" target="_blank" rel="noopener">Cabify ↗</a></div></div>
  </div>
  ${subteCiudad(t, c)}<div class="card"><h3>Cómo llegar</h3>
    <div class="f2"><input id="rDesde" placeholder="Desde (ej. aeropuerto, terminal, hostel)"><input id="rHasta" placeholder="Hasta (ej. centro, museo)"></div>
    <div class="row" style="margin-top:8px"><button class="primary" data-a="ruta" data-id="transit">🚇 En transporte público</button><button data-a="ruta" data-id="walking">🚶 A pie</button><button data-a="ruta" data-id="driving">🚕 En auto / Uber</button></div>
    <div id="map"></div><button style="margin-top:8px" data-a="dondeEstoy">📍 ¿Dónde estoy?</button><div class="small mute" style="margin-top:6px">El mapa muestra líneas de subte, tren y bus. Las rutas se abren en Google Maps.</div></div>`
  );
}
let map = null;
async function loadCity(t) {
  const c = V.city;
  if (!c) return;
  const still = () => V.city === c && V.tab === 'ciudades' && V.view === 'trip' && $('#clima');
  let g;
  try {
    g = await geocode(c);
  } catch {
    if (still()) $('#clima').textContent = 'Sin conexión: no pude cargar el clima.';
    return;
  }
  if (!still()) return;
  if (!g) {
    $('#clima').innerHTML = 'No encontré esta ciudad. Probá con «Ciudad, País».';
    $('#map').style.display = 'none';
    return;
  }
  if (map) {
    map.remove();
    map = null;
  }
  {
    map = L.map('map').setView([g.lat, g.lon], 12);
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
    const tp = L.tileLayer('https://tile.memomaps.de/tilegen/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: 'Mapa: memomaps.de CC-BY-SA · datos © OpenStreetMap',
    });
    tp.addTo(map);
    L.control.layers({ 'Transporte público': tp, Calles: osm }).addTo(map);
    L.marker([g.lat, g.lon], { icon: PIN }).addTo(map).bindPopup(g.nombre);
    capasCiudad(t, c, g, map).catch(() => {});
  }
  try {
    const w = await weather(g);
    if (!still()) return;
    const [e, txt] = WX(w.current.weather_code);
    const dias = w.daily.time
      .map((d, i) => {
        const [de] = WX(w.daily.weather_code[i]);
        const inT = t.desde && d >= t.desde && d <= (t.hasta || t.desde);
        return `<div class="${inT ? 'in' : ''}"><div>${fDate(d, { weekday: 'short', day: 'numeric' })}</div><div class="e">${de}</div><b>${Math.round(w.daily.temperature_2m_max[i])}°</b> <span class="mute">${Math.round(w.daily.temperature_2m_min[i])}°</span><div class="mute">💧${w.daily.precipitation_probability_max[i] ?? 0}%</div></div>`;
      })
      .join('');
    $('#clima').classList.remove('mute');
    $('#clima').innerHTML = `<div class="small mute">${h(g.nombre)}${g.reg ? ', ' + h(g.reg) : ''}${g.pais ? ', ' + h(g.pais) : ''}</div>
      <div class="now"><span class="e">${e}</span><div><b>${Math.round(w.current.temperature_2m)}°</b><div class="small mute">${txt} · sensación ${Math.round(w.current.apparent_temperature)}° · viento ${Math.round(w.current.wind_speed_10m)} km/h · humedad ${w.current.relative_humidity_2m}%</div></div></div>
      <div class="wx">${dias}</div><div id="hist" class="small" style="margin-top:8px"></div>`;
    const ult = w.daily.time[w.daily.time.length - 1];
    if (t.desde && (t.hasta || t.desde) > ult) {
      const hi = await climaHistorico(g, t);
      if (!still() || !hi) return;
      $('#hist').innerHTML =
        `<b>Para tus fechas</b> el pronóstico todavía no llega. Como referencia, en esas mismas fechas de ${hi.anio}: máxima promedio <b>${hi.max}°</b>, mínima <b>${hi.min}°</b>, ${hi.lluvia} de ${hi.dias} días con lluvia.`;
    } else if (t.desde) $('#hist').innerHTML = '<span class="mute">Los días resaltados caen dentro del viaje.</span>';
  } catch {
    if (still()) $('#clima').textContent = 'No pude cargar el clima. Revisá la conexión.';
  }
}

export { consejosHtml, listaPrep, loadCity, loadTras, map, recordatorios, tabCiudades, tabGastos, tabItin };

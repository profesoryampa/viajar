import { cheapest, cuando, fijarPagos, itemPrice, nV, optMonto, sorted, totals } from './calculos';
import { avisosChk, chkHtml } from './checkin';
import { consejosHtml, loadCity, loadTras, tabCiudades, tabGastos, tabItin } from './ciudad';
import { URBANO, llegada } from './conexiones';
import { updConv, viewConv } from './conversor';
import { avisoCopia } from './copias';
import { conv } from './cotizaciones';
import { loadRuta } from './dias';
import { escDet } from './escalas';
import { $, S, TIPOS, V, enc, h, save, trip } from './estado';
import { fDate, fLong, fmt, hoy, nDias, url } from './fechas';
import { avisosFron, fronHtml, tabFron } from './fronteras';
import { hospHoras } from './hospedaje';
import { tabHoy } from './inicio';
import { tabJuntos } from './juntos';
import { Nube } from './nube';
import { tabOffline } from './offline';
import { formasHtml, pagoHtml } from './pagos';
import { Pasaje } from './pasaje';
import { syncRuta, tabRuta } from './recorrido';
import { resHtml } from './reservas';
import { olvidarRevision, tabRevisor } from './revisor';
import { avisosCel, tabRoaming } from './roamingver';
import { salaHtml, tabSalas } from './salasver';
import { btnIr } from './visitas';
import { abajoHtml, docsHtml, itemResumen, loadHoy, paisDe, sinT, situacion, tabMas } from './uso';

/* ============ Vistas ============ */
let ultPant = '';
function render() {
  olvidarRevision();
  const t = trip();
  if (t && V.view === 'trip') {
    fijarPagos(t);
    if (t.ruta) syncRuta(t);
    save();
  }
  $('#nav').innerHTML =
    `<button data-a="home" class="${V.view === 'home' ? 'on' : ''}">Mis viajes</button>` +
    (t
      ? ''
      : `<button data-a="goConv" class="${V.view === 'conv' ? 'on' : ''}">💱 Conversor</button><button data-a="goCons" class="${V.view === 'cons' ? 'on' : ''}">🧭 Consejos</button>`);
  $('#app').innerHTML =
    V.view === 'conv'
      ? viewConv()
      : V.view === 'cons'
        ? `<h1>Consejos para viajar gastando menos</h1>${consejosHtml(null)}`
        : t && V.view === 'trip'
          ? viewTrip(t)
          : viewHome();
  document.body.classList.toggle('conNav', !!t);
  $('#abajo').innerHTML = t ? abajoHtml() : '';
  const pant = [V.view, V.tripId, V.tab].join();
  if (pant !== ultPant) {
    ultPant = pant;
    scrollTo(0, 0);
  }
  if (t && V.view === 'trip' && V.tab === 'hoy') loadHoy(t);
  if (V.view === 'conv') updConv();
  if (t && V.view === 'trip' && V.tab === 'ciudades') loadCity(t);
  if (t && V.view === 'trip' && V.tab === 'itinerario') loadTras(t);
  if (t && V.view === 'trip') loadRuta(t);
}
function viewHome() {
  const cards = S.trips
    .map((t) => {
      const st = situacion(t),
        x = st.enCurso || st.prox,
        n = t.desde ? nDias(hoy(), t.desde) : null; // la plata no se muestra acá: está en Más → Presupuesto
      return `<div class="card"><h2>${h(t.nombre)}</h2>
    <div class="mute small">${t.desde ? fDate(t.desde) + ' → ' + fDate(t.hasta, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fechas'} · ${t.viajeros.length || 1} viajero${t.viajeros.length > 1 ? 's' : ''}</div>
    <div style="margin:10px 0 2px"><b>${st.etapa === 'durante' ? '📍 ' + h(st.ciudad || 'En viaje') : st.etapa === 'despues' ? 'Viaje terminado' : n == null ? 'Falta poner las fechas' : n === 1 ? 'Falta 1 día' : `Faltan ${n} días`}</b></div>
    ${x && st.etapa !== 'despues' ? `<div class="small mute">Sigue: ${itemTitle(x)}${x.fecha ? ' · ' + fDate(x.fecha) : ''}${x.hora ? ' ' + x.hora : ''}</div>` : ''}
    <div class="row" style="margin-top:12px"><button class="primary" data-a="open" data-id="${t.id}">Abrir</button>
    <button data-a="dup" data-id="${t.id}" title="Usar como plantilla">Duplicar</button>
    <button class="ghost danger right" data-a="delTrip" data-id="${t.id}">Borrar</button></div></div>`;
    })
    .join('');
  return (
    avisoCopia() +
    avisosFron(S.trips) +
    avisosChk(S.trips) +
    avisosCel(S.trips) +
    `<div class="row"><div class="grow"><h1>Mis viajes</h1><div class="mute">Armá cada viaje tramo por tramo y compará precios.</div></div>
    <button class="primary" data-a="newTrip">+ Nuevo viaje</button></div>
  <div style="height:14px"></div>
  ${
    S.trips.length
      ? `<div class="grid">${cards}</div>`
      : `<div class="card empty"><div style="font-size:42px">🎒</div><p>Todavía no hay viajes.</p>
    <div class="row" style="justify-content:center"><button class="primary" data-a="newTrip">Crear mi primer viaje</button><button data-a="demo">Ver un viaje de ejemplo</button></div></div>`
  }
  <div class="row small mute" style="margin-top:18px"><span id="nubeEst" role="status">${Nube.texto()}</span>
    <button data-a="export">Exportar copia</button><button data-a="import">Importar copia</button><a class="btn" href="/cuenta">👤 Mi cuenta</a></div>`
  );
}
const barCls = (x, p) => (!p ? '' : x > p ? 'over' : x > p * 0.85 ? 'warn' : '');
function viewTrip(t) {
  const tabs = {
    hoy: tabHoy,
    itinerario: tabItin,
    gastos: tabGastos,
    ciudades: tabCiudades,
    mas: tabMas,
    recorrido: tabRuta,
    resumen: tabResumen,
    consejos: consejosHtml,
    revisor: tabRevisor,
    offline: tabOffline,
    juntos: tabJuntos,
    fronteras: tabFron,
    salas: tabSalas,
    roaming: tabRoaming,
  };
  const sub = {
      recorrido: 'Recorrido',
      resumen: 'Presupuesto',
      consejos: 'Consejos',
      revisor: 'Revisor del viaje',
      offline: 'Usar sin internet',
      juntos: 'Viajar juntos',
      fronteras: 'Fronteras y formularios',
      salas: 'Salas VIP',
      roaming: 'Celular y roaming',
    }[V.tab],
    ed = ['mas', 'recorrido', 'resumen'].includes(V.tab);
  return `${sub ? '<button class="ghost" data-a="tab" data-id="mas">‹ Más</button>' : ''}<div class="row" style="margin-bottom:12px"><div class="grow"><h1>${sub || h(t.nombre)}</h1>
    <div class="mute small">${sub ? h(t.nombre) + ' · ' : ''}${t.desde ? fDate(t.desde) + ' → ' + fDate(t.hasta, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + (nDias(t.desde, t.hasta) + 1) + ' días' : 'Sin fechas'}${t.viajeros.length ? ' · ' + h(t.viajeros.join(', ')) : ''}</div></div>
    ${ed ? '<button data-a="editTrip">Editar viaje</button>' : ''}</div>
  ${['hoy', 'itinerario'].includes(V.tab) ? avisosFron([t]) + avisosChk([t]) + avisosCel([t]) : ''}${tabs[V.tab](t)}`;
}
function tabResumen(t) {
  const T = totals(t),
    m = (x) => fmt(x, t.moneda),
    P = t.presupuesto || 0,
    disp = P - T.total,
    pv = T.presViaje,
    lv = pv == null ? null : pv - T.viaje.total;
  const rest = t.desde && t.hasta ? Math.max(1, nDias(hoy() > t.desde ? hoy() : t.desde, t.hasta) + 1) : 0;
  const prox = sorted(t.items).find((it) => it.fecha && it.fecha >= hoy());
  const st = (l, v, c = '') => `<div class="stat"><span>${l}</span><b class="${c}">${v}</b></div>`;
  const w = (x, b) => Math.max(0, Math.min(100, b > 0 ? (x / b) * 100 : 0)),
    B = Math.max(P, T.total),
    BV = Math.max(pv || 0, T.viaje.total);
  const filas = Object.entries(T.det)
    .sort((a, b) => T.cats[b[0]] - T.cats[a[0]])
    .map(
      ([k, d]) =>
        `<tr><td>${h(k)}</td><td class="n">${d.antes ? m(d.antes) : '—'}</td><td class="n">${d.viaje ? m(d.viaje) : '—'}</td><td class="n"><b>${m(T.cats[k])}</b></td></tr>`,
    )
    .join('');
  return `<div class="card"><h2>💼 Presupuesto total</h2><div class="small mute" style="margin-bottom:8px">Todo el viaje, con los pasajes que ya compraron.</div>
    <div class="stats">${st('Presupuesto total', P ? m(P) : '—')}${st('Ya pagado antes de salir', m(T.antes.pag))}${T.antes.pend ? st('Falta pagar antes de salir', m(T.antes.pend)) : ''}${st('Durante el viaje', m(T.viaje.total))}${st('Costo total', m(T.total))}${P ? st(disp < 0 ? 'Excedido' : 'Libre', m(Math.abs(disp)), disp < 0 ? 'neg' : 'pos') : ''}${nV(t) > 1 ? st('Total por persona', m(T.total / nV(t))) : ''}</div>
    <div class="bar seg"><i class="ok" style="width:${w(T.antes.pag, B)}%"></i><i class="warn" style="width:${w(T.antes.pend, B)}%"></i><i style="width:${w(T.viaje.total, B)}%"></i></div>
    <div class="small mute ley"><span class="k ok"></span>Pagado antes${T.antes.pend ? '<span class="k warn"></span>Falta pagar antes' : ''}<span class="k"></span>Durante el viaje</div>
    ${T.sinPrecio.length ? `<p class="small neg">Pagados pero sin precio, así que no suman: ${T.sinPrecio.map((it) => `<button class="ghost neg" data-a="yaPago" data-id="${it.id}">${h(it.clase === 'tramo' ? it.origen + ' → ' + it.destino : it.ciudad || it.nombre)} · cargar precio</button>`).join(' ')}</p>` : ''}
    ${T.sin ? `<p class="small neg">${T.sin} importe(s) sin cotización: abrí el Conversor y actualizá las cotizaciones.</p>` : ''}</div>
  <div class="card"><h2>🎒 Durante el viaje</h2><div class="small mute" style="margin-bottom:8px">Solo lo que se paga desde que salen${t.desde ? ' (el ' + fDate(t.desde) + ')' : ''}: no cuenta los pasajes comprados antes.</div>
    <div class="stats">${st('Para gastar en el viaje', pv == null ? '—' : m(pv), pv < 0 ? 'neg' : '')}${st('Gastado hasta ahora', m(T.viaje.pag))}${st('Previsto, sin pagar', m(T.viaje.pend))}${lv == null ? '' : st(lv < 0 ? 'Excedido' : 'Libre', m(Math.abs(lv)), lv < 0 ? 'neg' : 'pos')}${lv > 0 && rest ? st('Libre por día', m(lv / rest)) : ''}</div>
    <div class="bar seg"><i class="${lv != null && lv < 0 ? 'over' : ''}" style="width:${w(T.viaje.pag, BV)}%"></i><i class="warn" style="width:${w(T.viaje.pend, BV)}%"></i></div>
    <div class="small mute ley"><span class="k ${lv != null && lv < 0 ? 'over' : ''}"></span>Gastado<span class="k warn"></span>Previsto</div>
    ${
      t.presViaje == null
        ? P
          ? '<div class="small mute" style="margin-top:6px">Es lo que queda del total después de los pagos previos. Para fijar otro monto, usá «Editar viaje».</div>'
          : ''
        : P && t.presViaje + T.antes.total > P
          ? `<p class="small neg">Los pagos previos más lo previsto para el viaje superan el presupuesto total en ${m(t.presViaje + T.antes.total - P)}.</p>`
          : ''
    }</div>
  ${formasHtml(t)}${filas ? `<div class="card" style="overflow-x:auto"><h3>En qué se va la plata</h3><table><tr><th></th><th class="n">Antes</th><th class="n">En viaje</th><th class="n">Total</th></tr>${filas}</table></div>` : ''}
  ${prox ? `<div class="card"><h3>Lo próximo</h3>${itemTitle(prox)} <span class="mute">· ${fLong(prox.fecha)}${prox.hora ? ' · ' + prox.hora : ''}</span></div>` : ''}`;
}
const itemTitle = (it) =>
  it.clase === 'tramo'
    ? `${TIPOS[it.tipo].split(' ')[0]} <b>${h(it.origen)} → ${h(it.destino)}</b>`
    : it.clase === 'hospedaje'
      ? `🛏️ <b>Hospedaje en ${h(it.ciudad)}</b>`
      : `🎟️ <b>${h(it.nombre)}</b>`;
// Kupos: buses en Chile y Perú. Abre la búsqueda con ciudades y fecha; si no reconoce la ruta, muestra el buscador
function kupos(it) {
  const a = paisDe(it.origen),
    b = paisDe(it.destino),
    c = (x) =>
      enc(
        sinT(Pasaje.canon(x))
          .replace(/^santiago de chile$/, 'santiago')
          .trim()
          .replace(/\s+/g, '-'),
      ),
    f = it.fecha >= hoy() ? '?date_onward=' + it.fecha.split('-').reverse().join('-') : '',
    u = (d, ok) => `https://www.kupos.${d}/` + (ok && f ? `es/pasajes-bus/${c(it.origen)},${a}/${c(it.destino)},${b}${f}` : '');
  return [
    ...(a === 'chile' || b === 'chile' ? [['Kupos Chile', u('cl', a && b)]] : []),
    ...(a === 'peru' || b === 'peru' ? [['Kupos Perú', u('pe', a === b)]] : []),
  ];
}
function searchLinks(t, it) {
  const n = nV(t),
    L = [];
  if (it.clase === 'tramo') {
    if (it.tipo === 'avion') {
      L.push(
        [
          'Google Flights',
          `https://www.google.com/travel/flights?q=${enc(`vuelos de ${it.origen} a ${it.destino}${it.fecha ? ' el ' + it.fecha : ''}`)}`,
        ],
        ['Turismocity', 'https://www.turismocity.com.ar/'],
        ['Skyscanner', 'https://www.skyscanner.com.ar/'],
      );
    } else if (it.tipo === 'bus' || it.tipo === 'combi') {
      L.push(...kupos(it), ['Plataforma 10', 'https://www.plataforma10.com.ar/'], ['Busbud', 'https://www.busbud.com/es']);
    } else if (it.tipo === 'taxi') {
      L.push(['Uber', 'https://m.uber.com/'], ['Cabify', 'https://cabify.com/'], ['DiDi', 'https://web.didiglobal.com/']);
    }
    if (![it.origen, it.destino].some((c) => ['chile', 'peru'].includes(paisDe(c))))
      L.push(['Rome2Rio (todas las formas)', `https://www.rome2rio.com/es/map/${enc(it.origen)}/${enc(it.destino)}`]);
    L.push([
      'Google Maps',
      `https://www.google.com/maps/dir/?api=1&origin=${enc(it.origen)}&destination=${enc(it.destino)}&travelmode=transit`,
    ]);
  } else if (it.clase === 'hospedaje') {
    const q = it.fecha && it.fechaFin;
    L.push(
      [
        'Booking',
        `https://www.booking.com/searchresults.es.html?ss=${enc(it.ciudad)}${q ? `&checkin=${it.fecha}&checkout=${it.fechaFin}` : ''}&group_adults=${n}&order=price`,
      ],
      [
        'Airbnb',
        `https://www.airbnb.com.ar/s/${enc(it.ciudad)}/homes?adults=${n}${q ? `&checkin=${it.fecha}&checkout=${it.fechaFin}` : ''}`,
      ],
      ['Hostelworld', 'https://www.spanish.hostelworld.com/'],
      ['Google Hoteles', `https://www.google.com/travel/hotels/${enc(it.ciudad)}`],
    );
  } else
    L.push(['Buscar en Google', `https://www.google.com/search?q=${enc((it.nombre || '') + ' ' + (it.ciudad || '') + ' precio entrada')}`]);
  return L.map(([l, u]) => `<a href="${h(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('');
}
function itemCard(t, it) {
  if (!V.ab.has(it.id)) return `<div class="card item" data-item="${it.id}">${itemResumen(t, it)}</div>`;
  const p = itemPrice(t, it),
    ch = it.opciones.length > 1 ? cheapest(it) : null;
  const noches = it.clase === 'hospedaje' && it.fecha && it.fechaFin ? nDias(it.fecha, it.fechaFin) : 0;
  const opts = it.opciones
    .map((o) => {
      const m = optMonto(t, it, o),
        b = conv(m, o.moneda, t.moneda),
        sel = p && p.o.id === o.id && !p.est;
      return `<div class="opt ${sel ? 'sel' : ''}"><button class="pick ${sel ? 'on' : ''}" data-a="pick" data-id="${it.id}" data-o="${o.id}" title="Elegir esta opción">${sel ? '✓' : ''}</button>
    <span class="grow">${h(o.proveedor || 'Opción')}${o.nota ? ` <span class="mute small">· ${h(o.nota)}</span>` : ''} ${ch && ch.id === o.id ? '<span class="tag">más barata</span>' : ''}</span>
    <span>${fmt(m, o.moneda)}${o.moneda !== t.moneda && b != null ? ` <span class="mute small">≈ ${fmt(b, t.moneda)}</span>` : ''}${noches > 1 ? ` <span class="mute small">(${fmt(m / noches, o.moneda)}/noche)</span>` : ''}</span>
    ${o.link ? `<a href="${h(url(o.link))}" target="_blank" rel="noopener" title="Abrir enlace">↗</a>` : ''}
    <button class="ghost" data-a="editOpt" data-id="${it.id}" data-o="${o.id}" title="Editar">✎</button><button class="ghost danger" data-a="delOpt" data-id="${it.id}" data-o="${o.id}" title="Quitar">✕</button></div>`;
    })
    .join('');
  return `<div class="card item" data-item="${it.id}">${itemResumen(t, it)}<div class="det"><div class="row"><span class="grow small mute">Estado (tocá para cambiarlo)</span>
    <button class="badge b-${it.estado}" data-a="estado" data-id="${it.id}" title="Cambiar estado">${it.estado}${it.estado === 'pagado' ? (cuando(t, it) === 'antes' ? ' antes de salir' : ' en viaje') : ''}</button></div>
  <div class="mute small" style="margin:2px 0 8px">${it.clase === 'tramo' ? TIPOS[it.tipo].replace(/^\S+ /, '') : ''}${it.hora ? (it.clase === 'tramo' ? ' · ' : '') + it.hora + ' hs' : ''}${it.clase === 'tramo' && llegada(it).hora ? ' → ' + llegada(it).hora + ' hs' + (llegada(it).fecha > it.fecha ? ' del ' + fDate(llegada(it).fecha) : '') : ''}${it.clase === 'actividad' && it.ciudad ? (it.hora ? ' · ' : '') + h(it.ciudad) : ''}${it.porPersona ? ' · precio por persona × ' + nV(t) : ''}${it.notas ? ' · ' + h(it.notas) : ''}</div>
  ${it.clase === 'hospedaje' ? `<div data-hosp="${it.id}">${hospHoras(t, it)}</div>` : ''}${it.clase === 'actividad' ? (it.direccion ? `<div class="cab"><span class="grow small">📍 ${h(it.direccion)}</span>${it.ciudad ? btnIr(it.id, it.nombre) : ''}</div>` : '') : resHtml(it)}${escDet(it)}${it.clase === 'tramo' && !it.opciones.length && !it.hora ? `<button class="primary" data-a="editItem" data-id="${it.id}">📷 Cargar pasaje (captura o a mano)</button>` : opts || (p ? '' : '<div class="mute small">Sin precios cargados todavía.</div>')}
  ${pagoHtml(t, it)}${p && p.est && it.opciones.length > 1 ? '<div class="small mute" style="margin-top:4px">Todavía no elegiste: en el presupuesto cuenta la más barata.</div>' : ''}
  <div class="row" style="margin-top:10px"><button data-a="addOpt" data-id="${it.id}">+ ${it.opciones.length ? 'Comparar otra opción' : 'Cargar precio'}</button>${it.estado !== 'pagado' ? `<button data-a="yaPago" data-id="${it.id}">💳 Ya está pago</button>` : ''}
    <button class="ghost right" data-a="editItem" data-id="${it.id}">Editar</button><button class="ghost danger" data-a="delItem" data-id="${it.id}">Borrar</button></div>
  <div class="links" style="margin-top:8px"><span class="mute small">Buscar precios: </span>${searchLinks(t, it)}</div>${it.clase === 'tramo' && !URBANO.includes(it.tipo) ? (it.tipo === 'avion' ? `<div class="tras" data-eq="${it.id}"></div>` : '') + fronHtml(t, it) + chkHtml(t, it) + salaHtml(it) + `<div class="tras" data-tras="${it.id}"></div>` : ''}${it.clase === 'actividad' ? '' : docsHtml(it)}</div></div>`;
}

export { itemCard, itemTitle, render };

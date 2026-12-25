/* Secuencia de días del recorrido: dónde duermen cada noche, cuántas quedan libres y cuántas conviene pasar en cada lugar. */
import { geocode } from './clima';
import { misma } from './conexiones';
import { $, S, V, h, trip } from './estado';
import { addDays, fDate, nDias } from './fechas';
import { geoDe } from './inicio';
import { Pasaje } from './pasaje';
import { calcRuta } from './recorrido';
import { desfase, dos, instante, zonaDe } from './revisor';
import { globo, paisDe, sinT } from './uso';
import { render } from './vistas';

// [ciudades, ideal, máximo, para qué alcanzan]. Son orientativas, para un viaje sin apuro y sin gastar de más.
const ESTADIA = [
  [['mendoza'], 3, 4, 'centro, bodegas y un día de montaña'],
  [['santiago de chile', 'santiago'], 3, 4, 'centro, cerros y una escapada a Valparaíso'],
  [['valparaiso', 'viña del mar'], 2, 3, 'cerros, miradores y playa'],
  [['iquique'], 2, 4, 'playa, centro histórico y las salitreras de Humberstone'],
  [['arica'], 1, 3, 'el morro, playa y el valle de Azapa'],
  [['tacna'], 1, 2, 'centro, comida y compras'],
  [['arequipa'], 3, 5, 'centro histórico, aclimatarse y el Cañón del Colca'],
  [['lima'], 3, 5, 'centro, Miraflores y Barranco; con más días, Paracas e Ica'],
  [['cusco', 'cuzco'], 5, 7, 'aclimatarse, Valle Sagrado y Machu Picchu'],
  [['puno'], 2, 3, 'el lago Titicaca y sus islas'],
  [['ica', 'paracas'], 2, 3, 'Huacachina y las islas Ballestas'],
  [['san pedro de atacama'], 3, 5, 'valles, lagunas y géiseres'],
  [['antofagasta', 'calama'], 1, 2, 'una parada corta'],
  [['la serena'], 2, 4, 'playa y Valle del Elqui'],
  [['salta'], 3, 5, 'centro, Cafayate y los valles'],
  [['tilcara', 'purmamarca', 'humahuaca'], 2, 4, 'la Quebrada y las Salinas'],
  [['jujuy', 'san salvador de jujuy'], 1, 2, 'una parada antes de la Quebrada'],
  [['buenos aires'], 4, 6, 'barrios, museos y teatros'],
  [['cordoba'], 2, 4, 'centro y sierras'],
  [['bariloche'], 4, 7, 'circuitos y caminatas'],
  [['ushuaia'], 3, 5, 'canal Beagle y parque nacional'],
  [['el calafate'], 3, 4, 'el glaciar y El Chaltén'],
  [['puerto iguazu', 'iguazu'], 2, 3, 'los dos lados de las cataratas'],
  [['mar del plata'], 3, 7, 'playa'],
  [['rosario'], 2, 3, 'costanera y centro'],
  [['la paz'], 3, 4, 'aclimatarse, teleférico y Tiwanaku'],
  [['uyuni'], 2, 3, 'el salar'],
  [['copacabana'], 1, 2, 'el lago y la Isla del Sol'],
  [['montevideo'], 2, 3, 'rambla y ciudad vieja'],
  [['colonia del sacramento', 'colonia'], 1, 2, 'el casco histórico'],
  [['asuncion'], 2, 3, 'centro y costanera'],
  [['rio de janeiro'], 4, 6, 'playas y cerros'],
  [['florianopolis'], 4, 7, 'playas'],
  [['sao paulo', 'san pablo'], 2, 4, 'museos y barrios'],
  [['bogota'], 3, 4, 'La Candelaria y Monserrate'],
  [['cartagena'], 3, 5, 'ciudad amurallada e islas'],
  [['medellin'], 3, 4, 'barrios y Guatapé'],
  [['quito'], 3, 4, 'centro y mitad del mundo'],
];
const estadia = (c) => {
  const k = sinT(c.split(',')[0]),
    k2 = sinT(Pasaje.canon(c)),
    x = ESTADIA.find((e) => e[0].includes(k) || e[0].includes(k2));
  return x ? { ideal: x[1], max: x[2], por: x[3] } : { ideal: 2, max: 4, por: '' };
};
const nochesTx = (n) => `${n} noche${n === 1 ? '' : 's'}`;
const hospDe = (t, c) => t.items.find((x) => x.clase === 'hospedaje' && misma(x.ciudad, c));
const reservado = (x) => !!x && (x.estado !== 'idea' || !!x.codigo);

// Noche por noche, en tramos seguidos: viaje, ciudad o libre
function secuencia(t, legs) {
  const l = [];
  if (!t.desde || !t.hasta) return l;
  const add = (tipo, de, a, ciudad, leg) => {
    const n = nDias(de, a);
    if (n > 0) l.push({ tipo, de, a, n, ciudad, leg });
  };
  let cur = t.desde,
    en = t.ruta.salida;
  for (const x of legs) {
    if (!x.fecha || !x.fin) break;
    if (x.fecha > cur) add('libre', cur, x.fecha, en, x);
    add('viaje', x.fecha, x.fin, `${x.de} → ${x.a}`, x);
    cur = x.fin;
    en = x.a;
    if (!x.vuelta && x.p.noches) {
      const f = addDays(cur, x.p.noches);
      add('ciudad', cur, f, x.a, x);
      cur = f;
    }
  }
  return l;
}
// Entre dos pasajes con fecha las noches están contadas: se reparten ahí, según cuánto da para hacer en cada lugar
function sugerir(t, legs) {
  const r = { noches: {}, sobran: 0, faltan: 0 };
  if (!t.desde || !t.hasta) return r;
  let ini = t.desde,
    g = [],
    enViaje = 0;
  const cerrar = (fin) => {
    const tot = nDias(ini, fin) - enViaje;
    if (!g.length) return;
    const quieta = (p) => p.noches === 0 || p.fijo || reservado(hospDe(t, p.ciudad)),
      flex = g.filter((p) => !quieta(p)).map((p) => ({ p, n: 0, ...estadia(p.ciudad) }));
    let q = tot - g.filter(quieta).reduce((a, p) => a + (p.noches || 0), 0);
    if (q < 0) {
      r.faltan -= q;
      q = 0;
    }
    if (q < flex.length) {
      r.faltan += flex.length - q;
      [...flex]
        .sort((a, b) => b.ideal - a.ideal)
        .slice(0, q)
        .forEach((x) => (x.n = 1));
      q = 0;
    } else {
      flex.forEach((x) => (x.n = 1));
      q -= flex.length;
      while (q > 0) {
        const x = flex.filter((x) => x.n < x.max).sort((a, b) => a.n / a.ideal - b.n / b.ideal || b.ideal - a.ideal)[0];
        if (!x) break;
        x.n++;
        q--;
      }
    }
    r.sobran += q;
    flex.forEach((x) => {
      r.noches[x.p.id] = x.n;
    });
  };
  for (const x of legs) {
    if (x.propio || x.vuelta) {
      cerrar(x.propio ? x.fecha : t.hasta);
      ini = x.fin;
      g = [];
      enViaje = 0;
    } else enViaje += nDias(x.fecha, x.fin) || 0;
    if (!x.vuelta) g.push(x.p);
  }
  return r;
}
// Tramos sin pasaje: duración aproximada, hora de salida y a qué hora (y qué día) llegarían
const enMin = (x) => +x.slice(0, 2) * 60 + +x.slice(3),
  deMin = (m) => dos(Math.floor(m / 60)) + ':' + dos(m % 60);
function horasRuta(de, a, medio) {
  if (!['bus', 'combi', 'auto'].includes(medio)) return 0;
  const x = geoDe(de),
    y = geoDe(a);
  if (!x || !y) return 0;
  const k = Math.PI / 180,
    q = Math.sin(((y.lat - x.lat) * k) / 2) ** 2 + Math.cos(x.lat * k) * Math.cos(y.lat * k) * Math.sin(((y.lon - x.lon) * k) / 2) ** 2,
    p1 = paisDe(de),
    p2 = paisDe(a);
  return Math.max(1, Math.round((12742 * Math.asin(Math.sqrt(q)) * 1.35) / 65)) + (p1 && p2 && p1 !== p2 ? 2 : 0); // la frontera suma unas 2 h
}
// Se guarda en la parada para que todos los dispositivos calculen igual
function horasDe(p, de) {
  if (p.dur) return p.dur;
  const k = [sinT(de), sinT(p.ciudad), p.medio].join('|');
  if (p.hr && p.hr.k === k) return p.hr.h;
  const n = horasRuta(de, p.ciudad, p.medio);
  if (n) p.hr = { k, h: n };
  return n;
}
function relojLlegada(fecha, hora, de, a, h) {
  const t = +instante(fecha, hora, de) + h * 36e5,
    z = zonaDe(a),
    d = new Date(t + (z ? desfase(z, t) : -new Date(t).getTimezoneOffset()) * 6e4).toISOString();
  return { fin: d.slice(0, 10), l: d.slice(11, 16) };
}
const LARGO = 9; // desde estas horas, si no eligen hora, se supone que viajan de noche
function estimar(p, de, fecha, previa) {
  if (p.medio === 'avion' || !fecha) return null;
  const h = horasDe(p, de);
  if (!h) return null;
  const base = h >= LARGO || p.noct ? '20:00' : '09:00';
  let s = p.sale || base;
  if (!p.sale && previa) {
    const m = Math.ceil((enMin(previa) + 90) / 30) * 30; // de paso: siguen un rato después de llegar
    if (m >= 1440) fecha = addDays(fecha, 1);
    else if (base === '09:00' || enMin(base) < m) s = deMin(m);
  }
  return { fecha, s, h, sup: !p.sale, ...relojLlegada(fecha, s, de, p.ciudad, h) };
}
const masDias = (n) => (n > 0 ? ` (+${n})` : '');
function estFila(l) {
  const e = l.est,
    p = l.p;
  if (!e) return '';
  const n = nDias(e.fecha, e.fin),
    mad = enMin(e.l) < 360,
    dia = (x) => fDate(x, { weekday: 'short', day: 'numeric', month: 'short' });
  const ops = e.h >= 5 ? ['08:00', '14:00', '20:00', '22:00'].map((s) => ({ s, ...relojLlegada(e.fecha, s, l.de, l.a, e.h) })) : [];
  return `<div class="est"><div class="parada"><div><label for="r-sale-${p.id}">¿A qué hora piensan salir?</label><select id="r-sale-${p.id}" data-r="sale" data-id="${p.id}"><option value="">No sé (calculo ${e.sup ? e.s : e.h >= LARGO ? '20:00' : '09:00'})</option>${Array.from(
    { length: 24 },
    (_, i) => dos(i) + ':00',
  )
    .map((x) => `<option ${p.sale === x ? 'selected' : ''}>${x}</option>`)
    .join('')}</select></div>
    <div><label for="r-dur-${p.id}">Horas de viaje</label><input id="r-dur-${p.id}" data-r="dur" data-id="${p.id}" type="number" min="0.5" max="90" step="0.5" inputmode="decimal" value="${p.dur || ''}" placeholder="unas ${e.h}"></div></div>
    <div class="sug">${n > 0 ? '🌙' : '🕑'} <span class="grow">Salen el ${dia(e.fecha)} a las ${e.s}${e.sup ? ' (supuesto)' : ''} y llegan el <b>${dia(e.fin)} a las ${e.l}</b>.${n > 0 ? ` Pasan ${nochesTx(n)} en viaje.` : ''}${mad ? ` <b class="neg">Llegan de madrugada: necesitarían hospedaje ya desde la noche anterior, o salir más tarde.</b>` : ''}</span></div>
    ${ops.length ? `<div class="ops">${ops.map((o) => `<button data-a="saleA" data-id="${p.id}" data-h="${o.s}" class="${o.s === e.s ? 'on' : ''}"><b>${o.s}</b><span class="small">llegan ${o.l}${masDias(nDias(e.fecha, o.fin))}</span></button>`).join('')}</div>` : ''}</div>`;
}
const estTx = (it) => (it.est ? `saliendo ${it.est.s}, con unas ${it.est.h} h de viaje` : '');
const cambios = (legs, s) => legs.filter((l) => !l.vuelta && s.noches[l.p.id] != null && s.noches[l.p.id] !== l.p.noches);

function diasHtml(t, legs, s) {
  if (!t.desde || !t.hasta) return '';
  const sq = secuencia(t, legs),
    tot = nDias(t.desde, t.hasta),
    sum = (k) => sq.filter((x) => x.tipo === k).reduce((a, x) => a + x.n, 0),
    c = sum('ciudad'),
    v = sum('viaje'),
    l = sum('libre'),
    ch = cambios(legs, s),
    L = legs.libres,
    d = (f) => nDias(t.desde, f) + 1,
    dia = (x) => fDate(x, { weekday: 'short', day: 'numeric', month: 'short' });
  const pend = legs.filter((x) => !x.vuelta && x.p.noches == null).length,
    nom = (id) => legs.find((x) => x.p.id === id);
  const fila = (x) =>
    `<li class="${x.tipo}"><span class="dd">Día ${d(x.de)}–${d(x.a)}</span><span class="grow"><b>${x.tipo === 'libre' ? `${nochesTx(x.n)} sin asignar` : h(x.ciudad)}</b><span class="small mute sub">${dia(x.de)} → ${dia(x.a)} · ${x.tipo === 'libre' ? (sq.indexOf(x) ? 'después de ' : 'antes de salir de ') + h(x.ciudad) : x.tipo === 'viaje' ? '🌙 noche en viaje' : nochesTx(x.n)}</span></span></li>`;
  return `<div class="card"><div class="eti">Sus días</div>
    <div class="gran">${L < 0 ? `Se pasan ${-L} día${L < -1 ? 's' : ''}` : l ? `Quedan ${nochesTx(l)} libre${l > 1 ? 's' : ''}` : pend ? 'Falta definir estadías' : 'Los días cierran justo ✓'}</div>
    <div class="mute small">Del ${fDate(t.desde)} al ${fDate(t.hasta)}: ${tot + 1} días, ${nochesTx(tot)}. ${c} en destinos${v ? `, ${v} viajando` : ''}${l ? `, ${l} sin asignar` : ''}.</div>
    <div class="tira" aria-hidden="true">${sq.map((x) => `<i class="${x.tipo}" style="flex:${x.n}">${x.tipo === 'viaje' ? '🌙' : x.n}</i>`).join('')}</div>
    <details ${l || L < 0 ? 'open' : ''}><summary class="small">Ver día por día</summary><ol class="dias">${sq.map(fila).join('')}<li class="${L < 0 ? 'mal' : ''}"><span class="dd">Día ${tot + 1}</span><span class="grow"><b>Vuelta a ${h(t.ruta.vuelta.ciudad || t.ruta.salida)}</b><span class="small mute sub">${dia(t.hasta)}</span></span></li></ol></details></div>
  ${
    ch.length || s.faltan || s.sobran
      ? `<div class="card aviso ${s.faltan ? 'mal' : 'inf'}"><div class="eti">💡 Reparto sugerido</div>
    ${s.faltan ? `<p><b>Faltan ${nochesTx(s.faltan)} para dormir al menos una en cada lugar.</b> Dejen algún lugar de paso, saquen una parada o alarguen el viaje.</p>` : ''}
    ${ch.map((x) => `<div class="fila"><span class="grow"><b>${h(x.a)}</b><span class="small mute sub">${x.p.noches == null ? 'sin definir' : 'ahora ' + (x.p.noches ? nochesTx(x.p.noches) : 'de paso')}</span></span><b>${s.noches[x.p.id] ? nochesTx(s.noches[x.p.id]) : 'de paso'}</b></div>`).join('')}
    ${s.sobran ? `<p class="small">Aun así ${s.sobran > 1 ? `sobran ${s.sobran} noches` : 'sobra 1 noche'}: pueden sumar otro lugar o quedarse más donde prefieran.</p>` : ''}
    ${ch.length ? '<button class="primary" style="margin-top:8px" data-a="sugTodo">Aplicar este reparto</button>' : ''}
    <p class="small mute" style="margin-bottom:0">Respeta los pasajes con fecha, los hospedajes reservados y las estadías que ustedes elijan. Las noches por lugar son orientativas.</p></div>`
      : ''
  }`;
}
// Línea de ayuda dentro de cada parada
function sugFila(t, l, s, sig) {
  if (l.vuelta) return '';
  const f = diaFila(t, l, sig);
  return f.mal ? f.tx : f.tx + sugFila2(t, l, s);
}
// Fechas de la estadía, y aviso si no coinciden con el viaje siguiente
function diaFila(t, l, sig) {
  const p = l.p;
  if (p.noches == null || !l.fin) return { tx: '' };
  const sale = addDays(l.fin, p.noches),
    fijo = sig && (sig.propio ? sig.fecha : sig.vuelta ? t.hasta : ''),
    N = fijo ? nDias(l.fin, fijo) : null,
    dif = fijo ? nDias(sale, fijo) : 0;
  const est = p.noches
    ? `<div class="small mute" style="margin-top:8px">🛏️ Del ${fDate(l.fin, { weekday: 'short', day: 'numeric', month: 'short' })} al ${fDate(sale, { weekday: 'short', day: 'numeric', month: 'short' })}</div>`
    : '';
  if (!dif) return { tx: est };
  const a = `${sig.vuelta ? 'la vuelta' : 'el viaje'} a ${h(sig.a)} es el ${fDate(fijo)}`;
  return {
    mal: true,
    dif,
    tx:
      est +
      `<div class="sug">⚠️ <span class="grow"><b class="neg">${dif > 0 ? `Falta${dif > 1 ? 'n' : ''} ${nochesTx(dif)}` : `Sobra${dif < -1 ? 'n' : ''} ${nochesTx(-dif)}`}.</b> ${p.noches ? `Con ${nochesTx(p.noches)} se van el ${fDate(sale)}` : `Pasan el ${fDate(sale)}`}, pero ${a}.</span>${N >= 0 && !reservado(hospDe(t, p.ciudad)) ? `<button data-a="noches" data-id="${p.id}" data-n="${N}">${N ? 'Quedarse ' + N : 'Dejar de paso'}</button>` : ''}</div>`,
  };
}
function sugFila2(t, l, s) {
  const p = l.p,
    e = estadia(p.ciudad),
    n = s.noches[p.id];
  const por = !e.por ? '' : n >= e.ideal ? ` Alcanza para ${e.por}.` : ` Para ${e.por} harían falta unas ${e.ideal}.`;
  if (p.noches === 0 || !t.desde || !t.hasta) return '';
  if (reservado(hospDe(t, p.ciudad)))
    return `<div class="sug">🛏️ <span class="grow">Ya hay un hospedaje reservado: no lo muevo.</span></div>`;
  if (p.fijo)
    return `<div class="sug">📌 <span class="grow">Estadía elegida por ustedes. Lo habitual: unas ${nochesTx(e.ideal)}${e.por ? ', para ' + e.por : ''}.</span><button class="ghost" data-a="sugSoltar" data-id="${p.id}">Sugerirme</button></div>`;
  if (n == null) return '';
  if (n === p.noches) return `<div class="sug">✓ <span class="grow">Es lo que mejor entra en sus fechas.${por}</span></div>`;
  return `<div class="sug">💡 <span class="grow">Sugerencia: <b>${n ? nochesTx(n) : 'pasar sin dormir'}</b>.${n ? por : ''}</span><span class="row" style="gap:6px"><button data-a="sugUna" data-id="${p.id}">Usar</button>${p.noches ? `<button class="ghost" data-a="sugFijar" data-id="${p.id}">Dejar ${p.noches}</button>` : ''}</span></div>`;
}
let geoRuta = '';
function loadRuta(t) {
  // ubica las ciudades para estimar las horas de ruta
  if (!t.ruta) return;
  const f = [t.ruta.salida, ...t.ruta.paradas.map((p) => p.ciudad)].filter((c) => c && !geoDe(c)),
    k = f.join('|');
  if (!k || k === geoRuta) return;
  geoRuta = k;
  Promise.allSettled(f.map(geocode)).then(() => {
    if (
      ['hoy', 'itinerario', 'recorrido', 'revisor'].includes(V.tab) &&
      V.tripId === t.id &&
      !$('#dlg').open &&
      !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)
    )
      render();
  });
}
const paradaId = (id) => trip().ruta.paradas.find((p) => p.id === id);
const sugAhora = () => {
  const t = trip();
  return sugerir(t, calcRuta(t));
};
let antesSug = null;
const A_DIAS = {
  sugTodo() {
    const t = trip(),
      s = sugAhora();
    antesSug = { id: t.id, n: t.ruta.paradas.map((p) => [p.id, p.noches]) };
    t.ruta.paradas.forEach((p) => {
      if (s.noches[p.id] != null) p.noches = s.noches[p.id];
    });
    globo('<span class="grow">✓ Reparto aplicado.</span><button data-a="sugDeshacer">Deshacer</button>');
  },
  sugDeshacer() {
    const t = antesSug && S.trips.find((x) => x.id === antesSug.id);
    if (t)
      antesSug.n.forEach(([id, n]) => {
        const p = t.ruta.paradas.find((x) => x.id === id);
        if (p) p.noches = n;
      });
    antesSug = null;
    $('#globo').hidden = true;
  },
  sugUna(d) {
    const n = sugAhora().noches[d.id];
    if (n != null) paradaId(d.id).noches = n;
  },
  sugFijar(d) {
    paradaId(d.id).fijo = true;
  },
  sugSoltar(d) {
    delete paradaId(d.id).fijo;
  },
  saleA(d) {
    const r = trip().ruta;
    [...r.paradas, r.vuelta].find((p) => p.id === d.id).sale = d.h;
  },
};

export {
  A_DIAS,
  cambios,
  diaFila,
  diasHtml,
  enMin,
  estFila,
  estTx,
  estimar,
  horasRuta,
  hospDe,
  loadRuta,
  masDias,
  nochesTx,
  paradaId,
  relojLlegada,
  reservado,
  sugFila,
  sugerir,
};

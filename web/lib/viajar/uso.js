/* Uso en viaje: menú de abajo, pantalla Hoy, gasto rápido y pasajes guardados en el teléfono.
   Se carga antes que el código de index.html y usa sus funciones recién cuando se la llama. */
import { item } from './acciones';
import { itemPrice, nV, sorted, totals } from './calculos';
import { gastoForm } from './captura';
import { cuantoAntes, fDia, fHora } from './checkin';
import { avisar, confirmar } from './dialogos';
import { WX, geocode, weather } from './clima';
import { URBANO, llegada } from './conexiones';
import { Equipaje } from './consejos';
import { conv } from './cotizaciones';
import { masDias, nochesTx } from './dias';
import { Docs, TOPE_ARCHIVO } from './docs';
import { viaDe } from './escalas';
import { $, CATS, S, V, h, save, trip, uid } from './estado';
import { fmt, hoy, iso, nDias } from './fechas';
import { enHoras, nEsc } from './formularios';
import { fronFaltan, fronFechas } from './fronteras';
import { diaSem } from './hospedaje';
import { geoDe, paradasDe, vistaDe } from './inicio';
import { FORMAS, MON_PAGO, monPago } from './pagos';
import { Pasaje } from './pasaje';
import { chkFaltan, codTx, conDuenio, docChips, docPreguntar, faltaCodTx, nombres } from './pasajeros';
import { faltaCod } from './reservas';
import { instante } from './revisor';
import { Traslados } from './traslados';
import { itemTitle, render } from './vistas';

/* ============ Pasajes y reservas guardados (IndexedDB: solo en este dispositivo) ============ */
const docBtn = (x) =>
  `<button data-a="docVer" data-id="${x.id}">${x.tipo === 'application/pdf' ? '📄' : '🖼️'} ${x.q ? `<b>${h(x.q)}</b> · ` : ''}${h(x.nombre.length > 24 ? x.nombre.slice(0, 20) + '…' : x.nombre)}</button>`;
const codHtml = (it, q) =>
  it.sep
    ? it.sep
        .filter((s) => s.codigo && (!q || s.id === q))
        .map((s) => `<div class="cod"><span>Reserva de ${h(s.id)}</span><b>${h(s.codigo)}</b></div>`)
        .join('')
    : it.codigo
      ? `<div class="cod"><span>Número de reserva</span><b>${h(it.codigo)}</b></div>`
      : '';
const docTx = (it) => (it.clase !== 'tramo' ? 'Guardar reserva' : it.tipo === 'avion' ? 'Guardar tarjeta de embarque' : 'Guardar pasaje');
const docsHtml = (it) =>
  `<div class="tras"><div class="row">${Docs.de(it.id).map(docBtn).join('')}<button data-a="docMas" data-id="${it.id}">📎 ${docTx(it)}</button></div></div>`;

/* ============ ¿Dónde están y qué sigue? ============ */
const sinT = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const PAIS_DE = {
  salta: 'argentina',
  mendoza: 'argentina',
  'buenos aires': 'argentina',
  'santiago de chile': 'chile',
  iquique: 'chile',
  arica: 'chile',
  tacna: 'peru',
  arequipa: 'peru',
  lima: 'peru',
  cusco: 'peru',
};
const paisDe = (n) => {
  if (!n) return '';
  const c = Pasaje.canon(n),
    g = S.geo[c.toLowerCase()] || S.geo[n.toLowerCase()];
  return PAIS_DE[sinT(c)] || sinT(g && g.pais);
};
const MON_PAIS = {
  argentina: 'ARS',
  chile: 'CLP',
  peru: 'PEN',
  bolivia: 'BOB',
  uruguay: 'UYU',
  paraguay: 'PYG',
  brasil: 'BRL',
  colombia: 'COP',
  mexico: 'MXN',
  'estados unidos': 'USD',
  ecuador: 'USD',
  'reino unido': 'GBP',
  espana: 'EUR',
  italia: 'EUR',
  francia: 'EUR',
  portugal: 'EUR',
  alemania: 'EUR',
};
const cruza = (it) => {
  const a = paisDe(it.origen),
    b = paisDe(it.destino);
  return !!a && !!b && a !== b;
};
const viajes = (t) => sorted(t.items).filter((x) => x.clase === 'tramo' && !URBANO.includes(x.tipo));
const cuandoSale = (it) => (it.fecha ? instante(it.fecha, it.hora || '23:59', it.origen) : null);
const cuandoLlega = (it) => {
  const l = llegada(it);
  return l.fecha ? instante(l.fecha, l.hora || it.hora || '12:00', it.destino) : null;
};
function situacion(t, ya = new Date()) {
  const vs = viajes(t),
    prox = vs.find((x) => x.fecha && cuandoSale(x) > ya) || null;
  const enCurso = vs.find((x) => x.hora && cuandoSale(x) <= ya && cuandoLlega(x) > ya) || null;
  const hechos = vs.filter((x) => x.fecha && cuandoLlega(x) <= ya && x !== prox),
    ult = hechos[hechos.length - 1];
  const ciudad = enCurso ? enCurso.destino : ult ? ult.destino : (t.ruta && t.ruta.salida) || (vs[0] && vs[0].origen) || '';
  const f = hoy(),
    etapa = !t.desde ? 'antes' : f < t.desde ? 'antes' : t.hasta && f > t.hasta && !enCurso ? 'despues' : 'durante';
  return { prox, enCurso, ciudad, etapa };
}
// Cuánto queda para hoy: lo libre del viaje repartido en los días que faltan, menos lo ya gastado hoy
function paraHoy(t) {
  const T = totals(t);
  if (T.presViaje == null || !t.desde || !t.hasta) return null;
  const f = hoy(),
    ini = f > t.desde ? f : t.desde,
    dias = Math.max(1, nDias(ini, t.hasta) + 1);
  const gast = t.gastos.filter((g) => g.fecha === f && f >= t.desde).reduce((a, g) => a + (conv(g.monto, g.moneda, t.moneda) || 0), 0);
  const libre = T.presViaje - T.viaje.total,
    dia = (libre + gast) / dias;
  return { dia, gast, queda: dia - gast, libre, dias };
}

/* ============ Itinerario compacto ============ */
function alertas(t, it) {
  const r = [],
    pas = it.fecha && ((it.fechaFin || it.fecha) < hoy() || (it.clase === 'tramo' && it.hora && cuandoSale(it) <= new Date()));
  if (pas) return r; // ya salió: no hay nada que resolver
  if (it.clase === 'tramo' && !URBANO.includes(it.tipo)) {
    if (!it.hora) r.push('Falta cargar el pasaje');
    const c = Traslados.checkin(it);
    if (c && c.abierto && !c.hecho) {
      const q = chkFaltan(t, it);
      r.push(q.length && q.length < t.viajeros.length ? `Falta el check-in de ${nombres(q)}` : 'Check-in abierto');
    }
    const fr = fronFechas(it);
    if (fr && fr.ya && fronFaltan(t, it).length) r.push('Falta la declaración de ingreso');
    if (it.agOjo || (it.sep || []).some((s) => s.agOjo)) r.push('La agencia pide atención');
    if (faltaCod(it)) r.push(faltaCodTx(it));
    if (it.tipo === 'avion' && it.hora) {
      if (!it.eq) r.push('Falta el equipaje');
      else if (Equipaje.avisos(it, nV(t), cruza(it)).length) r.push('Revisar equipaje');
    }
  }
  if (it.clase === 'hospedaje' && !it.opciones.length && it.estado === 'idea' && !it.codigo) r.push('Falta reservar');
  return r;
}
function itemResumen(t, it) {
  const p = itemPrice(t, it),
    l = it.clase === 'tramo' ? llegada(it) : null,
    al = alertas(t, it),
    n = Docs.de(it.id).length;
  const noches = it.clase === 'hospedaje' && it.fecha && it.fechaFin ? nDias(it.fecha, it.fechaFin) : 0;
  const d = [
    !it.hora && it.est ? `≈ ${it.est.s} → ${it.est.l}${masDias(nDias(it.fecha, it.fechaFin))} estimado` : '',
    it.hora ? it.hora + (l && l.hora ? ' → ' + l.hora + (l.fecha > it.fecha ? ' (+' + nDias(it.fecha, l.fecha) + ')' : '') : '') : '',
    noches ? `${diaSem(it.fecha)} → ${diaSem(it.fechaFin)} · ${nochesTx(noches)}` : '',
    it.clase === 'actividad' ? h(it.ciudad || '') : '',
    p && p.base != null ? fmt(p.base, t.moneda) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<button class="res" data-a="abrir" data-id="${it.id}" aria-expanded="${V.ab.has(it.id)}"><span class="grow"><span class="tit">${itemTitle(it)}</span>
    <span class="mute small sub">${d || 'Sin datos todavía'}${it.codigo ? ` · 🎟️ <b>${h(codTx(it))}</b>` : ''}${n ? ' · 📎' : ''}</span>${nEsc(it) ? `<span class="small sub">🔀 ${viaDe(it)}</span>` : ''}${al.length ? `<span class="alerta">⚠️ ${al[0]}${al.length > 1 ? ` y ${al.length - 1} más` : ''}</span>` : ''}</span>
    ${V.ab.has(it.id) ? '' : `<span class="badge b-${it.estado}">${it.estado}</span>`}<span class="fl" aria-hidden="true">${V.ab.has(it.id) ? '▴' : '▾'}</span></button>`;
}

/* ============ Datos en vivo de la pantalla principal (las vistas están en inicio.js) ============ */
let hoyN = 0;
async function loadHoy(t) {
  const n = ++hoyN,
    vivo = () => n === hoyN && V.view === 'trip' && V.tab === 'hoy',
    s = situacion(t);
  const clima = async () => {
    const el = $('#hoyClima');
    if (!el || !s.ciudad) return;
    try {
      const g = await geocode(s.ciudad),
        w = g && (await weather(g));
      if (!w || !vivo()) return;
      const i = Math.max(0, w.daily.time.indexOf(hoy())),
        d = w.daily,
        x = WX(w.current.weather_code);
      $('#hoyClima').innerHTML =
        `${s.etapa === 'antes' ? `Hoy en ${h(s.ciudad)}: ` : ''}${x[0]} <b>${Math.round(w.current.temperature_2m)}°</b> ${x[1].toLowerCase()} · máx ${Math.round(d.temperature_2m_max[i])}°, mín ${Math.round(d.temperature_2m_min[i])}° · lluvia ${d.precipitation_probability_max[i] ?? 0} %`;
    } catch {}
  };
  const tras = async () => {
    const el = $('#hoyTras'),
      it = el && t.items.find((x) => x.id === el.dataset.id);
    if (!it || !it.hora) return;
    try {
      const p = await Traslados.calcular(t, it);
      if (!p || !vivo() || !$('#hoyTras')) return;
      $('#hoyTras').innerHTML = p.pegado
        ? `📍 Ya están en ${h(p.est.txt)}. Preséntense ${cuantoAntes(p.antic)} antes.`
        : `<div class="salir">⏰ Salgan a las <b>${fHora(p.salir)}</b>${iso(new Date(p.salir.getFullYear(), p.salir.getMonth(), p.salir.getDate(), 12)) !== it.fecha ? ' del ' + fDia(p.salir) : ''}</div><div class="mute">Desde ${h(p.desde.txt)} hasta ${h(p.est.txt)}: ${enHoras(p.min)} en auto, Uber aprox. ${fmt(p.cmin, p.mon)} a ${fmt(p.cmax, p.mon)}</div>`;
    } catch {}
  };
  // el mapa necesita ubicar cada ciudad una sola vez; después queda guardado
  const mapa = async () => {
    const f = paradasDe(t).filter((p) => !geoDe(p.ciudad));
    if (!f.length) return;
    for (const p of f) {
      try {
        await geocode(Pasaje.canon(p.ciudad));
      } catch {
        return;
      }
    }
    if (vivo() && vistaDe(t) === 'mapa' && !$('#dlg').open && f.some((p) => geoDe(p.ciudad))) render();
  };
  await Promise.all([clima(), tras(), mapa()]);
}

/* ============ Más ============ */
function tabMas() {
  const f = (a, id, i, tx, sub) =>
    `<button class="fila" data-a="${a}" data-id="${id}"><span class="ico">${i}</span><span class="grow"><b>${tx}</b><span class="mute small sub">${sub}</span></span><span class="mute">›</span></button>`;
  return `<div class="colum"><div class="card">${f('reservas', '', '🎟️', 'Mis reservas', 'Códigos, agencia y pasajes guardados')}${f('tab', 'recorrido', '🗺️', 'Recorrido', 'Ciudades, orden y noches')}${f('tab', 'fronteras', '🛂', 'Fronteras y formularios', 'Qué piden para entrar a cada país')}${f('tab', 'roaming', '📶', 'Celular y roaming', 'Qué cubre cada empresa y qué pack comprar')}${f('tab', 'salas', '🛋️', 'Salas VIP', 'En qué aeropuertos entran con Visa o American Express')}${f('tab', 'resumen', '💼', 'Presupuesto', 'Total, pagado antes y gasto en viaje')}${f('tab', 'consejos', '🧭', 'Consejos', 'Lista para preparar, fronteras y seguridad')}${f('goConv', '', '💱', 'Conversor', 'Pesos, dólares, soles y más')}${f('tab', 'revisor', '🔎', 'Revisor del viaje', 'Conexiones, noches sin cama y cambios de hora')}</div>
  <div class="card">${f('tab', 'juntos', '👥', 'Viajar juntos', 'Invitar y ver quiénes tienen acceso')}${f('tab', 'offline', '📴', 'Usar sin internet', 'Guardar mapas, clima y pasajes')}${f('personalizar', '', '🎛️', 'Pantalla principal', 'Elegir la vista y los accesos')}${f('editTrip', '', '✏️', 'Editar viaje', 'Fechas, viajeros y presupuesto')}${f('ics', '', '🔔', 'Avisos al calendario', 'Check-in y horas de salida')}${f('pdf', '', '📄', 'Resumen en PDF', 'Itinerario, pendientes y presupuesto para descargar')}${f('export', '', '⬇️', 'Exportar copia', 'Un archivo con todos los viajes, sin los adjuntos')}<a class="fila" href="/cuenta"><span class="ico">👤</span><span class="grow"><b>Mi cuenta</b><span class="mute small sub">Nombre, contraseña y salir</span></span><span class="mute">›</span></a></div></div>`;
}
const ABAJO = [
  ['hoy', '🏠', 'Hoy'],
  ['itinerario', '🗓️', 'Itinerario'],
  ['gastos', '💵', 'Gastos'],
  ['ciudades', '🏙️', 'Ciudades'],
  ['mas', '☰', 'Más'],
];
function abajoHtml() {
  const act = V.view !== 'trip' || !ABAJO.some((x) => x[0] === V.tab) ? 'mas' : V.tab;
  return ABAJO.map(
    ([k, i, l]) =>
      `<button data-a="tab" data-id="${k}" class="${k === act ? 'act' : ''}" ${k === act ? 'aria-current="page"' : ''}><span aria-hidden="true">${i}</span>${l}</button>`,
  ).join('');
}

/* ============ Gasto en dos toques ============ */
const CAT_ICO = { Comida: '🍲', 'Transporte urbano': '🚌', 'Paseos y entradas': '🎟️', Compras: '🛍️', Otros: '✳️' };
function gastoRapido(t) {
  const mon = MON_PAGO,
    dlg = $('#dlg'),
    vs = t.viajeros,
    fo = S.ultForma || 'efectivo';
  dlg.innerHTML = `<form id="gr"><h2>¿Cuánto gastaron?</h2><div class="grm"><input name="monto" type="number" step="any" min="0" inputmode="decimal" placeholder="0" aria-label="Monto" autocomplete="off"><select name="moneda" aria-label="Moneda">${monPago(
    t,
  )
    .map(([a]) => `<option ${a === mon ? 'selected' : ''}>${a}</option>`)
    .join('')}</select></div>
    <div id="grEq" class="small mute" role="status">&nbsp;</div>
    <div class="chips grp" id="grF"><span class="small mute">Con</span>${FORMAS.map(([k, i, l]) => `<button type="button" data-a="grChip" data-id="${k}" class="${k === fo ? 'on' : ''}">${i} ${l}</button>`).join('')}</div>
    ${vs.length > 1 ? `<div class="chips grp" id="grQ"><span class="small mute">Pagó</span>${['', ...vs].map((v) => `<button type="button" data-a="grChip" data-id="${h(v)}" class="${v === (vs.includes(t.ultPago) ? t.ultPago : '') ? 'on' : ''}">${v ? h(v) : 'Sin indicar'}</button>`).join('')}</div>` : ''}
    <div class="small mute">Tocá la categoría y queda anotado:</div><div class="grc">${CATS.map((c) => `<button type="button" data-a="grCat" data-id="${c}"><span>${CAT_ICO[c] || '✳️'}</span>${c}</button>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button type="button" class="ghost" data-a="grMas">Con más detalle</button><button type="button" class="right" data-a="close">Cancelar</button></div></form>`;
  const f = $('#gr'),
    eq = () => {
      const x = +f.monto.value,
        b = x > 0 && f.moneda.value !== t.moneda ? conv(x, f.moneda.value, t.moneda) : null;
      $('#grEq').innerHTML = b != null ? '≈ ' + fmt(b, t.moneda) : '&nbsp;';
    };
  f.onsubmit = (e) => {
    e.preventDefault();
    $('#grEq').textContent = 'Elegí una categoría para guardarlo.';
  };
  f.monto.oninput = eq;
  f.moneda.onchange = () => {
    f.dataset.toc = '1';
    eq();
  };
  dlg.showModal();
  f.monto.focus();
}
let globoT = 0;
function globo(html) {
  const g = $('#globo');
  g.innerHTML = html;
  g.hidden = false;
  clearTimeout(globoT);
  globoT = setTimeout(() => {
    g.hidden = true;
  }, 7000);
}

const A_USO = {
  plata() {
    V.plata = !V.plata;
  },
  abrir(d) {
    V.ab.has(d.id) ? V.ab.delete(d.id) : V.ab.add(d.id);
  },
  pasados() {
    V.pas = !V.pas;
  },
  verItem(d) {
    $('#dlg').close();
    V.view = 'trip';
    V.tab = 'itinerario';
    V.ab.add(d.id);
    const x = trip().items.find((i) => i.id === d.id);
    if (x && x.fecha && (x.fechaFin || x.fecha) < hoy()) V.pas = true;
    save();
    render();
    const c = document.querySelector(`[data-item="${d.id}"]`);
    if (c) c.scrollIntoView({ block: 'start' });
    return false;
  },
  gastoRapido() {
    gastoRapido(trip());
    return false;
  },
  grCat(d) {
    const t = trip(),
      f = $('#gr'),
      x = +f.monto.value;
    if (!(x > 0)) {
      $('#grEq').innerHTML = '<b class="neg">Primero poné el monto.</b>';
      f.monto.focus();
      return false;
    }
    const p = document.querySelector('#grQ .on'),
      fo = document.querySelector('#grF .on'),
      g = {
        id: uid(),
        desc: '',
        monto: x,
        moneda: f.moneda.value,
        cat: d.id,
        fecha: hoy(),
        pagoPor: p ? p.dataset.id : '',
        forma: fo ? fo.dataset.id : '',
      };
    if (p) t.ultPago = g.pagoPor;
    if (g.forma) S.ultForma = g.forma;
    t.gastos.push(g);
    $('#dlg').close();
    save();
    render();
    const q = situacion(t).etapa === 'durante' && paraHoy(t);
    globo(
      `<span class="grow">✓ ${fmt(x, g.moneda)} en ${g.cat}.${q ? ` ${q.queda < 0 ? 'Hoy se pasaron por' : 'Quedan para hoy'} <b>${fmt(Math.abs(q.queda), t.moneda)}</b>` : ''}</span><button data-a="grDeshacer" data-id="${g.id}" data-t="${t.id}">Deshacer</button>`,
    );
    return false;
  },
  grDeshacer(d) {
    const t = S.trips.find((x) => x.id === d.t);
    if (t) t.gastos = t.gastos.filter((g) => g.id !== d.id);
    $('#globo').hidden = true;
  },
  grMas() {
    const f = $('#gr'),
      p = document.querySelector('#grQ .on'),
      fo = document.querySelector('#grF .on'),
      v = { forma: fo ? fo.dataset.id : '', monto: f.monto.value, moneda: f.moneda.value, pagoPor: p ? p.dataset.id : '' };
    $('#dlg').close();
    gastoForm(trip(), null, v);
    return false;
  },
  docMas(d) {
    const i = $('#docFile');
    i.dataset.item = d.id;
    i.click();
    return false;
  },
  docVer(d) {
    const x = Docs.get(d.id);
    if (!x) return false;
    const u = URL.createObjectURL(x.blob),
      dlg = $('#dlg'),
      it = item(x.item);
    dlg.innerHTML = `<div class="doc"><div class="row"><h2 class="grow" style="margin:0">${h(x.nombre)}</h2><button data-a="close">Cerrar</button></div>${it ? codHtml(it, x.q) : ''}${conDuenio(trip(), it) ? docChips(trip(), x) : ''}
      ${x.tipo.startsWith('image/') ? `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${h(x.nombre)}"></a><div class="small mute">Tocá la imagen para ampliarla.</div>` : `<p><a class="btn" href="${u}" target="_blank" rel="noopener">Abrir el PDF ↗</a></p>`}
      <div class="row"><a class="small" href="${u}" download="${h(x.nombre)}">Descargar</a><button class="ghost danger right" data-a="docQuitar" data-id="${x.id}">Quitar</button></div></div>`;
    dlg.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(u), 6e4), { once: true });
    if (!dlg.open) dlg.showModal();
    return false;
  },
  docQuitar(d) {
    confirmar({
      titulo: '¿Quitar este archivo?',
      texto: 'Se borra de la app para todas las personas del viaje. Si lo necesitás, descargalo antes.',
      aceptar: 'Quitar archivo',
      peligro: true,
    }).then((si) => {
      if (si)
        Docs.quitar(d.id)
          .then(() => {
            $('#dlg').close();
            render();
          })
          .catch(() => avisar('No pude quitar el archivo', { texto: 'Revisá la conexión y probá de nuevo.' }));
    });
    return false;
  },
};
const C_USO = {
  async doc(el) {
    const id = el.dataset.item,
      fs = [...el.files];
    el.value = '';
    const it = trip() && item(id);
    if (!it || !fs.length) return;
    const ok = fs.filter((f) => /^image\/|^application\/pdf$/.test(f.type) && f.size <= TOPE_ARCHIVO);
    if (ok.length < fs.length)
      avisar('Algunos archivos no se guardaron', { texto: 'Se pueden guardar imágenes y PDF de hasta 15 MB.', tipo: 'info' });
    try {
      const nv = [];
      for (const f of ok) {
        const x = await Docs.agregar(id, f);
        if (x) nv.push(x);
      }
      if (ok.length) {
        it.conDoc = true;
        if ($('#vent')) $('#dlg').close();
        save();
        render();
        globo('✓ Guardado: se ve sin internet y le llega a quienes viajan.');
        if (nv.length && conDuenio(trip(), it)) docPreguntar(trip(), nv);
      }
    } catch {
      avisar('No pude guardar el archivo', { texto: 'Puede faltar espacio en el dispositivo o estar en modo privado.' });
    }
  },
};

export {
  A_USO,
  C_USO,
  MON_PAIS,
  abajoHtml,
  alertas,
  codHtml,
  cruza,
  cuandoLlega,
  cuandoSale,
  docBtn,
  docTx,
  docsHtml,
  globo,
  itemResumen,
  loadHoy,
  paisDe,
  paraHoy,
  sinT,
  situacion,
  tabMas,
  viajes,
};

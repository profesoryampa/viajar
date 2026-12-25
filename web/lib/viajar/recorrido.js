import { sorted } from './calculos';
import { URBANO, hospEn, llegada, misma, sigue } from './conexiones';
import { diaFila, diasHtml, enMin, estFila, estimar, hospDe, nochesTx, reservado, sugFila, sugerir } from './dias';
import { escDet } from './escalas';
import { $, TIPOS, V, enc, h, save, trip, uid } from './estado';
import { addDays, fDate, fLong, nDias } from './fechas';
import { nEsc, openForm } from './formularios';
import { render } from './vistas';

/* ============ Recorrido: de acá salen los tramos y hospedajes ============ */
// Con datos propios: no se pisa ni se borra al cambiar el recorrido
const cargado = (it) =>
  !it.auto ||
  !!(it.hora || it.sep || it.codigo || it.conDoc || it.opciones.length || it.notas || it.horaIn || it.horaOut || it.estado !== 'idea');
const nParada = (ciudad, noches = null, medio = 'bus') => ({ id: uid(), ciudad, noches, medio, noct: false });
function calcRuta(t) {
  const r = t.ruta,
    usados = new Set(),
    avisos = [],
    legs = [];
  let cur = t.desde || '',
    desdeC = r.salida,
    previa = '';
  const todas = [...r.paradas, ...(r.vuelta.ciudad ? [r.vuelta] : [])];
  todas.forEach((p, i) => {
    const vuelta = p === r.vuelta;
    const it = t.items.find(
      (x) => x.clase === 'tramo' && !usados.has(x) && !URBANO.includes(x.tipo) && misma(x.origen, desdeC) && misma(x.destino, p.ciudad),
    );
    if (it) usados.add(it);
    const propio = it && cargado(it) && it.fecha;
    let fecha,
      fin,
      est = null;
    if (vuelta) legs.libres = t.hasta && cur ? nDias(cur, propio ? it.fecha : t.hasta) : 0;
    if (propio) {
      fecha = it.fecha;
      fin = llegada(it).fecha;
      if (cur && fecha < cur)
        avisos.push(
          `El pasaje ${desdeC} → ${p.ciudad} es del ${fDate(fecha)}, pero según el recorrido recién llegan a ${desdeC} o terminan la estadía el ${fDate(cur)}.`,
        );
      else if (cur && fecha > cur && !vuelta && i)
        avisos.push(`Entre ${desdeC} y ${p.ciudad} hay ${nDias(cur, fecha)} noche(s) sin asignar.`);
    } else {
      fecha = vuelta && t.hasta && cur && cur < t.hasta ? t.hasta : cur;
      est = estimar(p, desdeC, fecha, fecha === cur ? previa : '');
      if (est) {
        fecha = est.fecha;
        fin = est.fin;
      } else fin = fecha && p.noct ? addDays(fecha, 1) : fecha;
    }
    legs.push({ p, it, vuelta, de: desdeC, a: p.ciudad, fecha, fin, propio, est });
    previa = p.noches ? '' : propio ? llegada(it).hora : est ? est.l : '';
    cur = fin && p.noches ? addDays(fin, p.noches) : fin;
    desdeC = p.ciudad;
  });
  legs.avisos = avisos;
  return legs;
}
function syncRuta(t) {
  const enUso = new Set(),
    legs = calcRuta(t);
  legs.forEach((l, i) => {
    let it = l.it;
    if (!it) {
      it = {
        id: uid(),
        clase: 'tramo',
        auto: true,
        opciones: [],
        elegida: null,
        tipo: l.p.medio,
        origen: l.de,
        destino: l.a,
        hora: '',
        horaFin: '',
        estado: 'idea',
        porPersona: true,
        notas: '',
      };
      t.items.push(it);
    }
    enUso.add(it);
    it.ord = i * 2;
    it.par = l.p.id;
    if (cargado(it)) l.p.medio = it.tipo;
    else Object.assign(it, { tipo: l.p.medio, origen: l.de, destino: l.a, fecha: l.fecha, fechaFin: l.fin });
    if (l.est && !cargado(it)) it.est = { s: l.est.s, l: l.est.l, h: l.est.h };
    else delete it.est;
    delete it.pend;
    delete it.sinHosp;
    if (l.vuelta) return;
    if (l.p.noches == null) {
      it.pend = true;
      return;
    }
    if (l.p.noches === 0) {
      it.sinHosp = true;
      return;
    }
    let hs = t.items.find((x) => x.clase === 'hospedaje' && !enUso.has(x) && misma(x.ciudad, l.a));
    if (!hs) {
      hs = {
        id: uid(),
        clase: 'hospedaje',
        auto: true,
        ciudad: l.a,
        opciones: [],
        elegida: null,
        estado: 'idea',
        porPersona: false,
        notas: '',
      };
      t.items.push(hs);
    }
    enUso.add(hs);
    hs.ord = i * 2 + 1;
    if (!hs.opciones.length && l.fin && (!hs.fecha || !reservado(hs))) {
      hs.fecha = l.fin;
      hs.fechaFin = addDays(l.fin, l.p.noches);
    }
  });
  t.items = t.items.filter((x) => enUso.has(x) || cargado(x));
  t.items.forEach((x) => {
    if (!enUso.has(x)) {
      delete x.ord;
      delete x.par;
      delete x.pend;
    }
  });
}
// Arranca de lo que ya esté cargado en el viaje
function rutaForm(t) {
  const tr = sorted(t.items).filter((x) => x.clase === 'tramo' && !URBANO.includes(x.tipo)),
    sal = tr[0] ? tr[0].origen : '';
  const ds = tr.map((x) => x.destino).filter((d, i, a) => !misma(d, sal) && (!i || !misma(d, a[i - 1])));
  openForm(
    '¿Cómo es el recorrido?',
    [
      { k: 'salida', l: '¿De dónde salen?', req: 1, ph: 'Ej. Salta' },
      { k: 'ultimo', l: '¿Cuál es el último lugar antes de empezar la vuelta?', req: 1, ph: 'Ej. Lima' },
      {
        k: 'medio',
        l: '¿Por qué lugares pasan antes? En orden, uno por línea',
        type: 'textarea',
        ph: 'Mendoza\nSantiago de Chile\nIquique',
      },
    ],
    { salida: sal, medio: ds.join('\n') },
    (o) => {
      const cs = o.medio
        .split(/[\n;,]|→|->/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!cs.length || !misma(cs[cs.length - 1], o.ultimo)) cs.push(o.ultimo);
      t.ruta = {
        salida: o.salida,
        paradas: cs.map((c) => {
          const a = tr.find((x) => misma(x.destino, c)),
            b = t.items.find((x) => x.clase === 'hospedaje' && misma(x.ciudad, c));
          const sg = a && sigue(t, a),
            paso = a && (a.sinHosp || (!b && sg && sg.fecha && sg.fecha === llegada(a).fecha));
          return nParada(c, paso ? 0 : b && b.fechaFin ? Math.max(1, nDias(b.fecha, b.fechaFin)) : null, a ? a.tipo : 'bus');
        }),
        vuelta: { id: uid(), ciudad: o.salida, medio: 'avion', noct: false },
      };
      V.tab = 'recorrido';
    },
  );
  const ta = $('#dlg textarea[name=medio]');
  if (ta) ta.rows = 5;
}
const MEDIOS = Object.entries(TIPOS).filter(([k]) => !URBANO.includes(k));
function tabRuta(t) {
  if (!t.ruta)
    return `<div class="card empty"><div style="font-size:42px">🗺️</div><p>Primero armamos el recorrido: de dónde salen, por dónde pasan y cuál es el último lugar antes de volver.<br>Con eso se crean solos todos los tramos.</p><button class="primary" data-a="rutaNueva">Armar el recorrido</button></div>`;
  const legs = calcRuta(t),
    sg = sugerir(t, legs),
    r = t.ruta,
    N = r.paradas.length,
    listos = legs.filter((l) => l.it && (l.it.hora || l.it.opciones.length)).length;
  const sel = (id, f, v, ops) =>
    `<select id="r-${f}-${id}" data-r="${f}" data-id="${id}">${ops.map(([k, n]) => `<option value="${k}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const corta = (x) => fDate(x, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''),
    tramoF = (a, b) => `${a.slice(0, 7) === b.slice(0, 7) ? corta(a).replace(/ [^ ]+$/, '') : corta(a)} → ${corta(b)}`,
    falta = (x) => `<span class="sub small avr">⚠️ ${x}</span>`;
  // Renglón siempre a la vista: ciudad, fechas, noches y lo que falta
  const reng = (l, i, ok, op) => {
    const p = l.p,
      n = p.noches,
      f = l.vuelta ? '' : diaFila(t, l, legs[i + 1]).dif,
      mad = l.est && enMin(l.est.l) < 360,
      cuando = l.vuelta
        ? l.fecha
          ? l.fin > l.fecha
            ? tramoF(l.fecha, l.fin)
            : corta(l.fecha)
          : ''
        : !l.fin
          ? ''
          : n
            ? tramoF(l.fin, addDays(l.fin, n))
            : n === 0
              ? `${corta(l.fin)} · de paso`
              : `llegan ${corta(l.fin)}`,
      nada = [ok ? '' : 'pasaje', n && !reservado(hospDe(t, p.ciudad)) ? 'hospedaje' : ''].filter(Boolean).join(' y '),
      fl = `<span class="fl" aria-hidden="true">${op ? '▴' : '▾'}</span>`;
    return `<div class="rcab"><button class="fila" id="r-ab-${p.id}" data-a="abrir" data-id="${p.id}" aria-expanded="${op}"><span class="ico" role="img" aria-label="${h((TIPOS[p.medio] || '').replace(/^\S+ /, ''))}">${(TIPOS[p.medio] || '🧭').split(' ')[0]}</span>
      <span class="grow"><b>${l.vuelta ? 'Vuelta a ' : ''}${h(l.a)}</b> ${fl}<span class="sub small mute">${cuando}</span>
      ${!l.vuelta && n == null ? falta('Elijan las noches') : ''}${f ? falta(`${f > 0 ? 'Falta' : 'Sobra'}${Math.abs(f) > 1 ? 'n' : ''} ${nochesTx(Math.abs(f))}`) : ''}${mad ? falta('Llegan de madrugada') : ''}${nada ? falta('Falta ' + nada) : ''}</span></button>
      ${l.vuelta ? '' : `<span class="noc cont" role="group" aria-label="Noches en ${h(p.ciudad)}"><button id="r-men-${p.id}" data-a="rNoche" data-id="${p.id}" data-o="-1" aria-label="Una noche menos en ${h(p.ciudad)}" ${n === 0 ? 'disabled' : ''}>−</button><span class="num" aria-live="polite"><b>${n == null ? '?' : n}</b><span class="small mute">${n === 1 ? 'noche' : 'noches'}</span></span><button id="r-mas-${p.id}" data-a="rNoche" data-id="${p.id}" data-o="1" aria-label="Una noche más en ${h(p.ciudad)}" ${n >= 30 ? 'disabled' : ''}>+</button></span>`}</div>`;
  };
  const fila = (l, i) => {
    const p = l.p,
      ok = l.it && (l.it.hora || l.it.opciones.length),
      op = V.ab.has(p.id);
    return `<div class="rpar" data-par="${p.id}">${reng(l, i, ok, op)}${
      op
        ? `<div class="rdet">
      <div class="parada"><div class="c1"><label for="r-ciudad-${p.id}">${l.vuelta ? 'Vuelven a' : 'Ciudad'}</label><input id="r-ciudad-${p.id}" data-r="ciudad" data-id="${p.id}" value="${h(p.ciudad)}"></div>
      <div class="c1"><label for="r-medio-${p.id}">Desde ${h(l.de)} en</label>${sel(p.id, 'medio', p.medio, MEDIOS)}</div></div>
      ${estFila(l)}${sugFila(t, l, sg, legs[i + 1])}
      ${l.it && nEsc(l.it) ? `<div class="small" style="margin-top:8px">${escDet(l.it)}</div>` : ''}
      <div class="row small" style="margin-top:8px">${l.propio || l.est ? '' : `<label class="row" style="gap:6px"><input type="checkbox" style="width:auto" id="r-noct-${p.id}" data-r="noct" data-id="${p.id}" ${p.noct ? 'checked' : ''}> 🌙 Viajan de noche y llegan al otro día</label>`}
      ${!l.it ? '' : l.it.estado === 'pagado' ? '<span class="badge b-pagado right">pagado</span>' : `<button class="right" data-a="yaPago" data-id="${l.it.id}">💳 Ya está pago</button>`}
      <button class="${ok ? '' : 'primary'}" data-a="editItem" data-id="${l.it ? l.it.id : ''}">${ok ? '✅ Pasaje cargado' : '📷 Cargar pasaje'}</button></div>
      ${l.vuelta ? '' : `<div class="row small" style="margin-top:8px"><button data-a="rMover" data-id="${p.id}" data-o="-1" ${i ? '' : 'disabled'}>↑ Antes</button><button data-a="rMover" data-id="${p.id}" data-o="1" ${i < N - 1 ? '' : 'disabled'}>↓ Después</button>${N > 1 ? `<button class="ghost danger right" data-a="rQuitar" data-id="${p.id}">✕ Quitar</button>` : ''}</div>`}</div>`
        : ''
    }</div>`;
  };
  const sinDef = r.paradas.filter((p) => p.noches == null).length;
  return `<div class="card"><h3>${[r.salida, ...legs.map((l) => l.a)].map(h).join(' → ')}</h3>
    <div class="small mute">${listos} de ${legs.length} pasajes cargados${sinDef ? ` · falta definir la estadía en ${sinDef} lugar(es)` : ''}</div>
    ${!t.desde || !t.hasta ? '<p class="small neg">Cargá las fechas de salida y de vuelta en «Editar viaje» para contar los días y sugerirles estadías.</p>' : ''}
    ${legs.avisos.map((a) => `<p class="small neg">${h(a)}</p>`).join('')}</div>
  ${diasHtml(t, legs, sg)}
  <div class="card"><div class="eti">Paradas · toquen una para cambiarla</div>
    <div class="rpar"><div class="rcab"><button class="fila" id="r-ab-salida" data-a="abrir" data-id="salida" aria-expanded="${V.ab.has('salida')}"><span class="ico" aria-hidden="true">🚩</span><span class="grow"><b>Salen de ${h(r.salida)}</b> <span class="fl" aria-hidden="true">${V.ab.has('salida') ? '▴' : '▾'}</span><span class="sub small mute">${t.desde ? corta(t.desde) : ''}</span></span></button></div>
    ${V.ab.has('salida') ? `<div class="rdet"><label class="small mute" for="r-salida">Ciudad de salida</label><input id="r-salida" data-r="salida" value="${h(r.salida)}"></div>` : ''}</div>
    ${legs.map((l, i) => fila(l, i) + (i === N - 1 ? '<div class="rpar" style="padding:10px 0"><button data-a="rAgregar">+ Agregar parada</button></div>' : '')).join('')}</div>`;
}
let rutaT = 0;
document.addEventListener('change', (e) => {
  const el = e.target,
    f = el.dataset && el.dataset.r;
  if (!f) return;
  const t = trip(),
    r = t.ruta;
  if (f === 'salida') {
    const v = el.value.trim();
    if (v) {
      if (misma(r.vuelta.ciudad, r.salida)) r.vuelta.ciudad = v;
      r.salida = v;
    }
  } else {
    const p = [...r.paradas, r.vuelta].find((x) => x.id === el.dataset.id);
    if (f === 'ciudad') {
      if (el.value.trim()) p.ciudad = el.value.trim();
    } else if (f === 'noct') p.noct = el.checked;
    else if (f === 'sale') {
      if (el.value) p.sale = el.value;
      else delete p.sale;
    } else if (f === 'dur') {
      if (+el.value > 0) p.dur = Math.min(90, +el.value);
      else delete p.dur;
    } else {
      p.medio = el.value;
      const l = calcRuta(t).find((x) => x.p === p);
      if (l && l.it) l.it.tipo = p.medio;
    }
  }
  save();
  clearTimeout(rutaT); // espera breve para no perder un clic en curso
  rutaT = setTimeout(() => {
    if (V.tab !== 'recorrido') return;
    const id = document.activeElement && document.activeElement.id;
    render();
    if (id && !$('#dlg').open) document.getElementById(id)?.focus();
  }, 250);
});
function nochesForm(t, p) {
  openForm(`¿Cuántas noches en ${p.ciudad}?`, [{ k: 'n', l: 'Noches', type: 'number', req: 1 }], { n: p.noches || 1 }, (o) => {
    p.noches = Math.max(1, Math.round(o.n || 1));
    p.fijo = true;
  });
}

function preguntaHosp(t, it) {
  if (it.pend) return true; // parada del recorrido sin definir
  if (it.clase !== 'tramo' || URBANO.includes(it.tipo) || it.sinHosp || hospEn(t, it)) return false;
  const p = sorted(t.items).find((x) => x.clase === 'tramo' && !URBANO.includes(x.tipo));
  if (p && p !== it && misma(p.origen, it.destino)) return false; // vuelta a casa
  const s = sigue(t, it);
  return !(s && s.fecha && s.fecha === llegada(it).fecha); // sale el mismo día: es conexión
}
const botonesHosp = (it) =>
  `<button class="primary" data-a="hospSi" data-id="${it.id}">🛏️ Sí, buscar hospedaje</button><button data-a="hospNo" data-id="${it.id}">➡️ No, seguimos viaje</button>`;
function dlgHosp(it) {
  const d = $('#dlg');
  d.innerHTML = `<h2>¿Se hospedan en ${h(it.destino)}?</h2><p class="mute">${llegada(it).fecha ? 'Llegan el ' + fLong(llegada(it).fecha) + (llegada(it).hora ? ' a las ' + llegada(it).hora : '') + '. ' : ''}Si solo están de paso, cargamos el próximo tramo desde ahí.</p>
    <div class="row">${botonesHosp(it)}<button class="ghost" data-a="close">Después lo decido</button></div>`;
  d.showModal();
}
function escala(t, it) {
  if (it.clase !== 'tramo' || URBANO.includes(it.tipo)) return '';
  if (preguntaHosp(t, it))
    return `<div class="card"><h3>¿Se hospedan en ${h(it.destino)}?</h3><div class="row">${botonesHosp(it)}</div></div>`;
  if (hospEn(t, it)) return '';
  const s = sigue(t, it),
    l = llegada(it);
  if (!s)
    return it.sinHosp
      ? `<div class="card small row"><span class="grow">🔁 De paso por <b>${h(it.destino)}</b>, sin hospedaje. Falta el próximo tramo.</span><button data-a="hospNo" data-id="${it.id}">+ Próximo tramo</button><button class="ghost" data-a="hospSi" data-id="${it.id}">Al final nos hospedamos</button></div>`
      : '';
  let esp = '';
  if (l.fecha && l.hora && s.fecha && s.hora) {
    const m = Math.round((new Date(s.fecha + 'T' + s.hora) - new Date(l.fecha + 'T' + l.hora)) / 6e4);
    esp =
      m < 0
        ? ` · <b class="neg">¡ojo! el próximo tramo sale antes de llegar</b>`
        : ` · ${Math.floor(m / 60) ? Math.floor(m / 60) + ' h ' : ''}${m % 60 ? (m % 60) + ' min ' : ''}de espera${m < 90 ? ' <b class="neg">(muy justo)</b>' : ''}`;
  }
  const lugar = { avion: 'Aeropuerto de ', bus: 'Terminal de ómnibus de ', tren: 'Estación de tren de ', barco: 'Puerto de ' },
    a = lugar[it.tipo],
    b = lugar[s.tipo];
  const link =
    a && b && a !== b
      ? `<a href="https://www.google.com/maps/dir/?api=1&origin=${enc(a + it.destino)}&destination=${enc(b + it.destino)}&travelmode=transit" target="_blank" rel="noopener">Cómo ir: ${a.split(' ')[0].toLowerCase()} → ${b.split(' ')[0].toLowerCase()} ↗</a>`
      : '';
  return `<div class="card small row"><span class="grow">🔁 De paso por <b>${h(it.destino)}</b>, sin hospedaje${esp}</span>${link}<button class="ghost" data-a="hospSi" data-id="${it.id}">Al final nos hospedamos</button></div>`;
}

export { calcRuta, cargado, dlgHosp, escala, nParada, nochesForm, preguntaHosp, rutaForm, syncRuta, tabRuta };

/* Pantalla principal: tres vistas (mapa, línea del viaje y accesos) que se eligen y personalizan.
   Automática = mapa mientras faltan días y accesos desde que salen. */
import { cityList, sorted } from './calculos';
import { trasHtml } from './checkin';
import { listaPrep } from './ciudad';
import { llegada, misma } from './conexiones';
import { avisoCopia } from './copias';
import { conv } from './cotizaciones';
import { Docs } from './docs';
import { escDet } from './escalas';
import { $, S, TIPOS, V, enc, h, save, trip } from './estado';
import { fDate, fLong, fmt, hoy, nDias } from './fechas';
import { openForm } from './formularios';
import { diaSem } from './hospedaje';
import { Pasaje } from './pasaje';
import { A } from './registro';
import { btnReservas, faltaCod, resHtml } from './reservas';
import { bRevisor } from './revisor';
import { Traslados } from './traslados';
import { MON_PAIS, alertas, codHtml, cuandoLlega, docBtn, docTx, paisDe, paraHoy, situacion, viajes } from './uso';
import { bVisitar, btnIr } from './visitas';
import { itemTitle, render } from './vistas';

const VISTAS = [
  ['mapa', '🗺️', 'Mapa'],
  ['linea', '📍', 'Línea'],
  ['accesos', '⚡', 'Accesos'],
];
const ACCESOS = [
  ['pasaje', '🎫', 'Mi pasaje'],
  ['llegar', '🚕', 'Cómo llegar'],
  ['dormir', '🛏️', 'Dónde dormimos'],
  ['mover', '🚌', 'Cómo moverse'],
  ['visitar', '📍', 'Para visitar'],
  ['clima', '🌤️', 'Clima'],
  ['emerg', '☎️', 'Emergencias'],
  ['conversor', '💱', 'Conversor'],
  ['consejos', '🧭', 'Consejos'],
];
const conf = () => ({
  vista: 'auto',
  acc: ['pasaje', 'llegar', 'dormir', 'mover', 'clima', 'emerg'],
  pend: true,
  plata: false,
  ...S.inicio,
});
const vistaDe = (t) => {
  const v = conf().vista;
  return v === 'auto' ? (situacion(t).etapa === 'durante' ? 'accesos' : 'mapa') : v;
};

/* ---- Paradas, en orden ---- */
function paradasDe(t) {
  const vs = viajes(t);
  if (!vs.length) return [];
  const ya = new Date(),
    l = [{ ciudad: vs[0].origen, inicio: true, sale: vs[0] }];
  vs.forEach((it, i) => l.push({ ciudad: it.destino, llega: it, sale: vs[i + 1], fin: i === vs.length - 1 }));
  let act = 0;
  l.forEach((p, i) => {
    if (p.llega && p.llega.fecha && cuandoLlega(p.llega) <= ya) act = i;
  });
  const dur = situacion(t).etapa;
  return l.map((p, i) => {
    const a = p.llega ? llegada(p.llega).fecha : '',
      b = (p.sale && p.sale.fecha) || '',
      n = a && b ? nDias(a, b) : 0;
    const hosp =
      p.llega && !p.fin
        ? t.items.find(
            (x) => x.clase === 'hospedaje' && misma(x.ciudad, p.ciudad) && (!a || !x.fecha || (x.fecha >= a && (!b || x.fecha <= b))),
          )
        : null;
    return {
      ...p,
      a,
      b,
      n,
      hosp,
      est: dur === 'antes' ? (i ? 'fut' : 'act') : dur === 'despues' || i < act ? 'hecho' : i === act ? 'act' : 'fut',
    };
  });
}
const geoDe = (n) => S.geo[n.toLowerCase()] || S.geo[Pasaje.canon(n).toLowerCase()];

/* ---- Mapa dibujado: no necesita internet una vez ubicadas las ciudades ---- */
function mapaSvg(t) {
  const ps = paradasDe(t)
    .map((p) => ({ ...p, g: geoDe(p.ciudad) }))
    .filter((p) => p.g);
  if (ps.length < 2) return '';
  const W = 400,
    H = 280,
    M = 34,
    la = ps.map((p) => p.g.lat),
    lo = ps.map((p) => p.g.lon),
    k = Math.cos((((Math.min(...la) + Math.max(...la)) / 2) * Math.PI) / 180);
  const dx = Math.max(0.5, (Math.max(...lo) - Math.min(...lo)) * k),
    dy = Math.max(0.5, Math.max(...la) - Math.min(...la)),
    e = Math.min((W - 2 * M - 120) / dx, (H - 2 * M) / dy);
  const x = (p) => W / 2 + (p.g.lon - (Math.max(...lo) + Math.min(...lo)) / 2) * k * e,
    y = (p) => H / 2 - (p.g.lat - (Math.max(...la) + Math.min(...la)) / 2) * e;
  // con escalas, la línea pasa por cada una que ya esté ubicada
  const seg = ps.slice(1).flatMap((p, i) => {
    const v = [ps[i], ...(p.llega.escalas || []).map((e) => ({ g: geoDe(e.ciudad) })).filter((e) => e.g), p];
    return v.slice(1).map((b, k) => [v[k], { ...p, g: b.g }]);
  });
  const lin = seg
    .map(([a, p]) => {
      const x1 = x(a),
        y1 = y(a),
        x2 = x(p),
        y2 = y(p),
        d = Math.hypot(x2 - x1, y2 - y1),
        avion = p.llega.tipo === 'avion',
        c = avion ? Math.min(40, d * 0.18) : 0,
        nx = d ? (-(y2 - y1) / d) * c : 0,
        ny = d ? ((x2 - x1) / d) * c : 0;
      return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}Q${((x1 + x2) / 2 + nx).toFixed(1)} ${((y1 + y2) / 2 + ny).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" class="${p.est === 'fut' ? 'fut' : 'ya'}" ${avion ? 'stroke-dasharray="6 5"' : ''}/>`;
    })
    .join('');
  // Un punto por ciudad; los nombres se acomodan para no pisarse (primero donde duermen)
  const un = [];
  ps.forEach((p) => {
    const u = un.find((q) => misma(q.ciudad, p.ciudad));
    if (!u) un.push({ ...p });
    else if (p.est === 'act') u.est = 'act';
  });
  const cajas = un.map((p) => [x(p) - 7, y(p) - 7, x(p) + 7, y(p) + 7]),
    choca = (c) =>
      c[0] < 2 || c[2] > W - 2 || c[1] < 2 || c[3] > H - 2 || cajas.some((b) => c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]);
  const rot = new Map();
  [...un]
    .sort((a, b) => (b.est === 'act') - (a.est === 'act') || (b.n || 0) - (a.n || 0))
    .forEach((p) => {
      const w = p.ciudad.length * 7.4 + 4,
        X = x(p),
        Y = y(p);
      for (const [c, tx, ty, an] of [
        [[X + 10, Y - 9, X + 10 + w, Y + 9], X + 11, Y + 5, 'start'],
        [[X - 10 - w, Y - 9, X - 10, Y + 9], X - 11, Y + 5, 'end'],
        [[X - w / 2, Y + 9, X + w / 2, Y + 26], X, Y + 22, 'middle'],
        [[X - w / 2, Y - 26, X + w / 2, Y - 9], X, Y - 13, 'middle'],
      ])
        if (!choca(c)) {
          cajas.push(c);
          rot.set(p, [tx, ty, an]);
          break;
        }
    });
  return `<svg class="mapa" viewBox="0 0 ${W} ${H}" role="group" aria-label="Recorrido: ${h(ps.map((p) => p.ciudad).join(', '))}">${lin}${un
    .map((p) => {
      const r = rot.get(p);
      return `<g data-a="verCiudad" data-id="${h(p.ciudad)}" class="pt ${p.est}" role="button" aria-label="Ver ${h(p.ciudad)}"><circle cx="${x(p).toFixed(1)}" cy="${y(p).toFixed(1)}" r="16" class="toc"/><circle cx="${x(p).toFixed(1)}" cy="${y(p).toFixed(1)}" r="${p.est === 'act' ? 7 : p.n || p.inicio ? 5 : 3.5}"/>${r ? `<text x="${r[0].toFixed(1)}" y="${r[1].toFixed(1)}" text-anchor="${r[2]}">${h(p.ciudad)}</text>` : ''}</g>`;
    })
    .join('')}</svg>`;
}

/* ---- Bloques que comparten las vistas ---- */
function encabezado(t, s) {
  if (s.etapa === 'antes') {
    const n = t.desde ? nDias(hoy(), t.desde) : null;
    return [
      n == null ? 'Sin fechas' : n === 1 ? 'Falta 1 día' : `Faltan ${n} días`,
      t.desde ? 'Salen el ' + fLong(t.desde) : 'Poné las fechas en Más → Editar viaje.',
    ];
  }
  return [
    s.enCurso ? 'En viaje a ' + h(s.enCurso.destino) : '📍 ' + h(s.ciudad || t.nombre),
    `${fLong(hoy())} · día ${nDias(t.desde, hoy()) + 1} de ${nDias(t.desde, t.hasta || hoy()) + 1}`,
  ];
}
const cuandoTxt = (it) => {
  const d = it.fecha ? nDias(hoy(), it.fecha) : null;
  return d == null ? '' : d <= 0 ? 'hoy' : d === 1 ? 'mañana' : fLong(it.fecha);
};
function horasHtml(it) {
  const l = llegada(it);
  return it.hora
    ? `<div class="horas"><b>${it.hora}</b>${l.hora ? ` → <b>${l.hora}</b>${l.fecha > it.fecha ? ` <span class="small">del ${fDate(l.fecha)}</span>` : ''}` : ''}</div>${escDet(it)}`
    : '<div>Todavía sin horario.</div>';
}
function bProximo(t, s) {
  const it = s.enCurso || s.prox;
  if (!it) return '';
  const ds = Docs.de(it.id);
  return `<div class="card"><div class="eti">${s.enCurso ? 'Viajando ahora' : 'Próximo viaje · ' + cuandoTxt(it)}</div><div class="ptit">${itemTitle(it)}</div>${horasHtml(it)}
    ${it.notas ? `<div class="small mute">${h(it.notas)}</div>` : ''}${s.enCurso ? '' : `<div id="hoyTras" data-id="${it.id}" class="small"></div>`}${faltaCod(it) && !it.sep ? '' : resHtml(it)}${alertas(
      t,
      it,
    )
      .map((x) => `<div class="alerta">⚠️ ${x}</div>`)
      .join('')}
    <div class="row" style="margin-top:10px">${ds.map(docBtn).join('') || (it.hora ? `<button data-a="docMas" data-id="${it.id}">📎 ${docTx(it)}</button>` : '')}<button data-a="verItem" data-id="${it.id}">Ver detalle</button></div></div>`;
}
const hospHoy = (t) => {
  const f = hoy();
  return t.items.find((x) => x.clase === 'hospedaje' && x.fecha && x.fecha <= f && (x.fechaFin || x.fecha) > f);
};
function hospInfo(t, hs) {
  const o = hs.opciones.find((o) => o.id === hs.elegida) || (hs.opciones.length === 1 ? hs.opciones[0] : null),
    q = hs.direccion ? hs.direccion + ', ' + hs.ciudad : o ? o.proveedor + ', ' + hs.ciudad : '';
  return `<div class="ptit">🛏️ <b>${h((o && o.proveedor) || hs.ciudad)}</b></div><div class="mute small">${h(hs.direccion || 'Sin dirección cargada')}${hs.fechaFin ? ` · salida el ${diaSem(hs.fechaFin)}${hs.horaOut ? ' hasta las ' + hs.horaOut : ', entre las 10 y las 12 h'}` : ''}</div>${codHtml(hs)}
    <div class="row" style="margin-top:10px">${q ? `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${enc(q)}">Cómo llegar ↗</a>` : ''}${Docs.de(hs.id).map(docBtn).join('')}<button data-a="verItem" data-id="${hs.id}">Ver detalle</button></div>`;
}
function bDormir(t, s) {
  const hs = s.etapa === 'durante' && hospHoy(t);
  return hs ? `<div class="card"><div class="eti">Esta noche duermen en</div>${hospInfo(t, hs)}</div>` : '';
}
function bActividades(t) {
  const ac = sorted(t.items).filter((x) => x.clase === 'actividad' && !x.eqDe && x.fecha === hoy());
  return ac.length
    ? `<div class="card"><div class="eti">Para hoy</div>${ac.map((x) => `<div class="cab"><button class="fila" data-a="verItem" data-id="${x.id}"><span class="grow">${itemTitle(x)}</span><span class="mute">${x.hora || ''} ›</span></button>${x.direccion && x.ciudad ? btnIr(x.id, x.nombre) : ''}</div>`).join('')}</div>`
    : '';
}
function bPlata(t, s) {
  const g = conf().plata && paraHoy(t);
  if (!g) return '';
  const m = (x) => fmt(x, t.moneda),
    dur = s.etapa === 'durante';
  if (!V.plata)
    return `<div class="card"><button class="fila" data-a="plata"><span class="ico">🔒</span><span class="grow">${dur ? 'Ver cuánto queda para hoy' : 'Ver el presupuesto por día'}</span><span class="mute">›</span></button></div>`;
  const ml = dur ? MON_PAIS[paisDe(s.ciudad)] : null,
    v = dur ? g.queda : g.dia,
    cl = ml && ml !== t.moneda ? conv(Math.abs(v), t.moneda, ml) : null;
  return `<div class="card"><button class="ghost" style="float:right" data-a="plata">Ocultar</button><div class="eti">${dur ? (v < 0 ? 'Hoy se pasaron por' : 'Les queda para hoy') : 'Para gastar por día'}</div><div class="plata ${v < 0 ? 'neg' : 'pos'}">${m(Math.abs(v))}${cl != null ? ` <span class="mute small">≈ ${fmt(cl, ml)}</span>` : ''}</div>
    <div class="small mute">${dur ? `Gastado hoy: ${m(g.gast)} de ${m(g.dia)}` : `Son ${m(g.libre)} libres en ${g.dias} días, descontando lo previsto.`}</div></div>`;
}
function bPendientes(t, s) {
  if (!conf().pend) return '';
  const p = [],
    vs = viajes(t).filter((x) => !x.fecha || x.fecha >= hoy()),
    add = (n, uno, mas, id) => {
      if (n)
        p.push(
          `<button class="fila" data-a="tab" data-id="${id}"><span class="grow">${n === 1 ? uno : mas.replace('#', n)}</span><span class="mute">›</span></button>`,
        );
    };
  add(vs.filter((x) => !x.hora).length, 'Cargar 1 pasaje', 'Cargar # pasajes', 'itinerario');
  add(vs.filter(faltaCod).length, 'Cargar 1 número de reserva', 'Cargar # números de reserva', 'itinerario');
  add(
    vs.filter((x) => x.tipo === 'avion' && x.hora && !x.eq).length,
    'Confirmar el equipaje de 1 vuelo',
    'Confirmar el equipaje de # vuelos',
    'itinerario',
  );
  add(
    t.items.filter((x) => x.clase === 'hospedaje' && alertas(t, x).length).length,
    'Reservar 1 hospedaje',
    'Reservar # hospedajes',
    'itinerario',
  );
  if (s.etapa === 'antes')
    add(
      listaPrep(t).filter((x) => !(t.prep || {})[x[0]]).length,
      '1 cosa por preparar antes de salir',
      '# cosas por preparar antes de salir',
      'consejos',
    );
  return p.length ? `<div class="card"><div class="eti">Pendientes</div>${p.join('')}</div>` : '';
}

/* ---- Las tres vistas ---- */
function vMapa(t, s) {
  const [a, b] = encabezado(t, s),
    svg = mapaSvg(t);
  return `<div class="card hero ancho port"><div><div class="gran">${a}</div><div class="mute">${b}</div><div id="hoyClima" class="small"></div></div>${svg || '<div class="small mute">Ubicando las ciudades en el mapa…</div>'}</div>
    ${bProximo(t, s)}${bDormir(t, s)}${bActividades(t)}${bVisitar(t, s)}${bRevisor(t)}${bPendientes(t, s)}${bPlata(t, s)}`;
}
function vLinea(t, s) {
  const [a, b] = encabezado(t, s),
    ab = V.par;
  const li = paradasDe(t)
    .map((p, i) => {
      const ds = p.inicio
        ? 'Salida'
        : p.fin
          ? 'Llegada' + (p.a ? ' el ' + fDate(p.a, { weekday: 'short', day: 'numeric', month: 'short' }) : '')
          : `${p.a ? fDate(p.a, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' : ''}${p.n ? `${p.n} noche${p.n > 1 ? 's' : ''}` : 'de paso'}`;
      const op = ab === i,
        f = (ac, id, ic, tx) =>
          `<button class="fila" data-a="${ac}" data-id="${h(id)}"><span class="ico">${ic}</span><span class="grow">${tx}</span><span class="mute">›</span></button>`,
        al = [p.llega, p.hosp].filter(Boolean).flatMap((x) => alertas(t, x));
      return `<li class="${p.est}"><button class="fila pdr" data-a="parada" data-id="${i}" aria-expanded="${op}"><span class="grow"><b>${h(p.ciudad)}</b><span class="mute small sub">${p.est === 'act' && s.etapa === 'durante' && !s.enCurso ? 'Están acá · ' : ''}${ds}</span>${al.length && p.est !== 'hecho' ? `<span class="alerta">⚠️ ${al[0]}${al.length > 1 ? ` y ${al.length - 1} más` : ''}</span>` : ''}</span><span class="fl">${op ? '▴' : '▾'}</span></button>
      ${op ? `<div class="pdet">${p.llega ? f('verItem', p.llega.id, TIPOS[p.llega.tipo].split(' ')[0], p.llega.hora ? `Desde ${h(p.llega.origen)}, ${p.llega.hora}${llegada(p.llega).hora ? ' → ' + llegada(p.llega).hora : ''}` : `Desde ${h(p.llega.origen)}, sin horario`) + escDet(p.llega) : ''}${p.hosp ? f('verItem', p.hosp.id, '🛏️', 'Hospedaje') : ''}${f('verCiudad', p.ciudad, '🏙️', 'Clima, mapa y transporte')}</div>` : ''}</li>`;
    })
    .join('');
  return `<div class="card hero ancho"><div class="gran">${a}</div><div class="mute">${b}</div><div id="hoyClima" class="small"></div></div>
    <div class="card"><div class="eti">Recorrido</div><ol class="linea">${li}</ol></div><div class="pila">${bProximo(t, s)}${bDormir(t, s)}${bActividades(t)}${bVisitar(t, s)}${bRevisor(t)}${bPendientes(t, s)}${bPlata(t, s)}</div>`;
}
function vAccesos(t, s) {
  const [a, b] = encabezado(t, s),
    it = s.enCurso || s.prox,
    c = conf().acc;
  return `<div class="card hero ancho"><div class="small">${a} · ${b}</div><div id="hoyClima" class="small"></div>
      ${
        it
          ? `<div class="eti" style="margin-top:10px">${s.enCurso ? 'Viajando ahora' : 'Próximo viaje · ' + cuandoTxt(it)}</div><div class="gran">${itemTitle(it)}</div>${horasHtml(it)}${s.enCurso ? '' : `<div id="hoyTras" data-id="${it.id}" class="small"></div>`}${alertas(
              t,
              it,
            )
              .slice(0, 2)
              .map((x) => `<div class="alerta">⚠️ ${x}</div>`)
              .join('')}`
          : `<div class="gran">No quedan viajes cargados</div>`
      }</div>
    ${
      c.length
        ? `<div class="accs ancho">${ACCESOS.filter((x) => c.includes(x[0]))
            .map(([k, i, l]) => `<button data-a="acceso" data-id="${k}"><span aria-hidden="true">${i}</span>${l}</button>`)
            .join('')}</div>`
        : ''
    }
    ${bActividades(t)}${bVisitar(t, s)}${bRevisor(t)}${bPendientes(t, s)}${bPlata(t, s)}`;
}
function tabHoy(t) {
  if (!t.items.length)
    return `<div class="card empty"><div style="font-size:42px">🗺️</div><p>Empecemos por el recorrido: de dónde salen, por dónde pasan y a dónde llegan.</p><button class="primary" data-a="tab" data-id="recorrido">Armar el recorrido</button></div>`;
  const s = situacion(t),
    v = vistaDe(t);
  const sel = `<div class="vistas" role="group" aria-label="Vista de la pantalla principal">${VISTAS.map(([k, i, l]) => `<button data-a="vista" data-id="${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${i} ${l}</button>`).join('')}<button data-a="personalizar" aria-label="Personalizar la pantalla principal">⚙️</button></div>`;
  if (s.etapa === 'despues') {
    return (
      sel +
      `<div class="colum"><div class="card hero ancho port"><div><div class="gran">¡Viaje terminado! 🧉</div><div class="mute">${fDate(t.desde)} → ${fDate(t.hasta)}</div><div class="row" style="margin-top:10px"><button data-a="tab" data-id="resumen">Ver cuánto costó</button><button data-a="tab" data-id="gastos">Ver las cuentas</button></div></div>${mapaSvg(t)}</div></div>`
    );
  }
  return sel + avisoCopia() + btnReservas(t) + `<div class="colum">${{ mapa: vMapa, linea: vLinea, accesos: vAccesos }[v](t, s)}</div>`;
}

/* ---- Ventanas de los accesos ---- */
function ventana(tit, cuerpo) {
  const d = $('#dlg');
  d.innerHTML = `<div class="doc"><div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">${tit}</h2><button data-a="close">Cerrar</button></div><div id="vent">${cuerpo}</div></div>`;
  if (!d.open) d.showModal();
}
const EMERG = {
  argentina: [
    'Argentina',
    [
      ['Policía', '911'],
      ['Ambulancia', '107'],
      ['Bomberos', '100'],
    ],
  ],
  chile: [
    'Chile',
    [
      ['Carabineros', '133'],
      ['Ambulancia', '131'],
      ['Bomberos', '132'],
    ],
  ],
  peru: [
    'Perú',
    [
      ['Policía', '105'],
      ['Ambulancia', '106'],
      ['Bomberos', '116'],
    ],
  ],
};
const ciudadUtil = (t, s) => (s.etapa === 'durante' ? s.ciudad : s.prox ? s.prox.destino : s.ciudad);
const IR = {
  pasaje(t, s) {
    const it = s.enCurso || s.prox;
    if (!it) return ventana('Mi pasaje', '<p>No hay viajes próximos cargados.</p>');
    const ds = Docs.de(it.id);
    if (ds.length === 1) return A.docVer({ id: ds[0].id });
    ventana(
      'Mi pasaje',
      `<div class="ptit">${itemTitle(it)}</div>${horasHtml(it)}${resHtml(it)}${ds.length ? `<div class="row">${ds.map(docBtn).join('')}</div>` : `<p class="mute">Todavía no guardaron ${it.tipo === 'avion' ? 'la tarjeta de embarque' : 'el pasaje'} en este dispositivo.</p><button class="primary" data-a="docMas" data-id="${it.id}">📎 ${docTx(it)}</button>`}`,
    );
  },
  llegar(t, s) {
    const it = s.prox;
    if (!it) return ventana('Cómo llegar', '<p>No hay viajes próximos cargados.</p>');
    ventana('Cómo llegar', `<div class="ptit">${itemTitle(it)}</div><p class="mute" id="llg">Calculando…</p>`);
    Traslados.calcular(t, it)
      .then((p) => {
        if ($('#llg')) $('#llg').outerHTML = `<div id="llg" class="tras">${trasHtml(t, it, p)}</div>`;
      })
      .catch(() => {
        if ($('#llg')) $('#llg').textContent = 'Sin conexión: no pude calcular el traslado.';
      });
  },
  dormir(t, s) {
    const f = hoy(),
      ya = hospHoy(t),
      hs = ya || sorted(t.items).find((x) => x.clase === 'hospedaje' && x.fecha >= f);
    ventana(
      'Dónde dormimos',
      hs
        ? `<div class="eti">${ya ? 'Esta noche' : 'Desde el ' + fLong(hs.fecha)} · ${h(hs.ciudad)}</div>${hospInfo(t, hs)}`
        : '<p>No hay hospedajes cargados.</p>',
    );
  },
  mover(t, s) {
    A.verCiudad({ id: ciudadUtil(t, s), o: 'mover' });
  },
  visitar(t, s) {
    A.verCiudad({ id: ciudadUtil(t, s), o: 'visitar' });
  },
  clima(t, s) {
    A.verCiudad({ id: ciudadUtil(t, s), o: 'clima' });
  },
  emerg(t, s) {
    const act = paisDe(s.ciudad),
      ps = [...new Set([act, ...cityList(t).map(paisDe)])].filter((p) => EMERG[p]);
    ventana(
      'Emergencias',
      (ps.length
        ? ps
            .map(
              (p) =>
                `<div class="eti" style="margin-top:12px">${EMERG[p][0]}${p === act ? ' · están acá' : ''}</div><div class="accs">${EMERG[p][1].map(([l, n]) => `<a class="btn" href="tel:${n}"><b>${n}</b>${l}</a>`).join('')}</div>`,
            )
            .join('')
        : '<p>No tengo los números de este país: búsquenlos antes de salir.</p>') +
        `<p class="small mute">Si pierden los documentos: denuncia policial y <a href="https://www.google.com/search?q=${enc('consulado argentino en ' + (s.ciudad || ''))}" target="_blank" rel="noopener">consulado argentino más cercano ↗</a></p>`,
    );
  },
  conversor() {
    V.view = 'conv';
    save();
    render();
  },
  consejos() {
    V.tab = 'consejos';
    save();
    render();
  },
};
const A_INICIO = {
  vista(d) {
    S.inicio = { ...S.inicio, vista: d.id };
  },
  parada(d) {
    V.par = V.par === +d.id ? null : +d.id;
  },
  verCiudad(d) {
    $('#dlg').close();
    const c = cityList(trip()).find((x) => misma(x, d.id)) || d.id;
    V.view = 'trip';
    V.tab = 'ciudades';
    V.city = c;
    save();
    render();
    const e = d.o && document.querySelector(`[data-bl="${d.o}"]`);
    if (e) e.scrollIntoView({ block: 'start' });
    return false;
  },
  acceso(d) {
    const t = trip();
    IR[d.id](t, situacion(t));
    return false;
  },
  personalizar() {
    const c = conf(),
      v = { vista: c.vista, pend: c.pend, plata: c.plata };
    ACCESOS.forEach(([k]) => (v['a_' + k] = c.acc.includes(k)));
    openForm(
      'Pantalla principal',
      [
        {
          k: 'vista',
          l: 'Qué vista mostrar',
          type: 'select',
          opts: [
            ['auto', 'Automática: mapa antes de salir, accesos en viaje'],
            ...VISTAS.map(([k, i, l]) => [k, `Siempre ${l.toLowerCase()}`]),
          ],
        },
        { k: 'pend', l: 'Mostrar los pendientes', type: 'checkbox' },
        { k: 'plata', l: 'Mostrar el botón del presupuesto (oculto con 🔒)', type: 'checkbox' },
        ...ACCESOS.map(([k, i, l]) => ({ k: 'a_' + k, l: `Acceso: ${i} ${l}`, type: 'checkbox' })),
      ],
      v,
      (o) => {
        S.inicio = { vista: o.vista, pend: o.pend, plata: o.plata, acc: ACCESOS.map((x) => x[0]).filter((k) => o['a_' + k]) };
      },
    );
    return false;
  },
};

export { A_INICIO, geoDe, paradasDe, tabHoy, ventana, vistaDe };

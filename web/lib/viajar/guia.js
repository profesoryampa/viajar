/* Santiago en metro y bus, paso a paso: calcula el recorrido con los datos oficiales, lo muestra, pide la
   explicación a la IA y lo guarda en el viaje. El cálculo está en micros.js y funciona sin internet. */
import { URBANO, misma } from './conexiones';
import { nV } from './calculos';
import { confirmar } from './dialogos';
import { V, h, save, trip, uid } from './estado';
import { fDate, fmt } from './fechas';
import { enHoras } from './formularios';
import { actual, mostrar, pintar, poner } from './llegar';
import { ARCHIVO, FUENTE, abrir, armar, calcular, cercanas, comoPagar, punto, vigente } from './micros';
import { exigir, pedir } from './nube';
import { ahoraEn, dos } from './revisor';
import { Subte } from './subte';
import { Traslados } from './traslados';
import { globo, situacion } from './uso';
import { render } from './vistas';

const conGuia = (c) => (Subte.de(c) || {}).nom === 'Santiago';
let red = null;
const cargarRed = () =>
  (red ||= fetch(ARCHIVO)
    .then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then(abrir)
    .catch((e) => {
      red = null;
      throw e;
    }));
// Pide el archivo de nuevo para que el service worker lo guarde, aunque ya esté cargado en la pantalla
const guardarRed = () =>
  fetch(ARCHIVO).then((r) => {
    if (!r.ok) throw new Error(r.status);
  });
const lugarGuia = async (c, tx) => {
  if (!conGuia(c)) return null;
  try {
    return punto(await cargarRed(), tx);
  } catch {
    return null; // sin los datos se busca como en las demás ciudades
  }
};

/* ---- Cuándo salen ---- */
const aTexto = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
const masMin = (c, m) => new Date(Date.parse(c + ':00Z') + m * 6e4).toISOString().slice(0, 16);
// Durante el viaje, ahora. Antes, las 10 del día siguiente a llegar (o de ese día, si se van enseguida)
function cuandoIr(t, c) {
  if (situacion(t).etapa === 'durante') return aTexto(ahoraEn(c));
  const v = t.items.filter((x) => x.clase === 'tramo' && x.fecha && !URBANO.includes(x.tipo)),
    llega = v
      .filter((x) => misma(x.destino, c))
      .map((x) => x.fechaFin || x.fecha)
      .sort()[0],
    sale = v
      .filter((x) => misma(x.origen, c) && (!llega || x.fecha >= llega))
      .map((x) => x.fecha)
      .sort()[0],
    otro = llega && masMin(llega + 'T10:00', 1440);
  return !llega ? '2027-01-13T10:00' : sale && otro.slice(0, 10) > sale ? llega + 'T10:00' : otro;
}

/* ---- Calcular ---- */
// Las distancias a pie por las calles de verdad: cerca de una autopista, la línea recta engaña
const caminatas = new Map();
async function porCalles(R, x) {
  const l = cercanas(R, x).slice(0, 45),
    k = x.lat + ',' + x.lon;
  if (l.length && navigator.onLine) {
    try {
      if (!caminatas.has(k)) {
        const p = ({ lat, lon }) => ({ lat: +lat.toFixed(5), lon: +lon.toFixed(5) }),
          q = JSON.stringify({ sources: [p(x)], targets: l.map(p), costing: 'pedestrian' }),
          j = await Traslados.pedir('https://valhalla1.openstreetmap.de/sources_to_targets?json=' + encodeURIComponent(q), 4000);
        caminatas.set(
          k,
          j.sources_to_targets[0].map((d) => d.distance && d.distance * 1000),
        );
      }
      const d = caminatas.get(k);
      return { ...x, cerca: l.map((y, i) => ({ ...y, m: d[i] ?? y.m * 1.5 })).filter((y) => y.m <= 1500) };
    } catch {}
  }
  return { ...x, cerca: l, estimado: true };
}
/** Completa `u` con las opciones de viaje y devuelve lo que se muestra, o null si hay que usar el cálculo simple. */
async function guiar(t, u) {
  let R;
  try {
    R = await cargarRed();
  } catch {
    return null;
  }
  u.cuando = u.cuando || cuandoIr(t, u.c);
  if (!vigente(R, u.cuando)) {
    u.fuera = `llegan hasta el ${fDate(R.hasta, { day: 'numeric', month: 'long', year: 'numeric' })}`;
    return null;
  }
  const [a, b] = await Promise.all([porCalles(R, u.A), porCalles(R, u.B)]),
    r = calcular(R, a, b, u.cuando);
  if (r.pie) return `<div>🚶 Queda cerca: son unos <b>${r.pie} min a pie</b>. Con «A pie» ven el camino.</div>`;
  if (!r.viajes.length)
    return `<div class="neg">${r.no === 'hora' ? `A esa hora no hay una combinación de metro y bus. Prueben con otro horario, o en Uber.` : `No hay paradas de metro ni de bus cerca de «${h(r.no === 'desde' ? u.de : u.a)}».`}</div>`;
  const v = armar(R, r.viajes[0]),
    cv = masMin(u.cuando, v.min + 180), // unas tres horas en el lugar
    vu = vigente(R, cv) ? calcular(R, b, a, cv).viajes[0] || null : null;
  u.gs = r.viajes.map((s) => ({ s, vu, ia: null }));
  u.op = 0;
  u.estimado = a.estimado || b.estimado;
  return dibujar(t, u, R);
}

/* ---- Mostrar ---- */
const nomLinea = (p) =>
  p.medio === 'metro'
    ? `Línea ${p.linea.slice(1)}`
    : p.medio === 'tren'
      ? `tren ${p.largo}`
      : p.linea === 'BA'
        ? 'bus gratuito de acercamiento'
        : `bus ${p.linea}`;
const chapa = (p) => `<span class="lin" style="background:${h(p.color)};color:${h(p.texto)}">${h(p.linea)}</span>`;
const paradaTx = (x) => `<b>${h(x.n)}</b>${x.cod ? ` <span class="mute">(parada ${h(x.cod)})</span>` : ''}`;
const cadaTx = (m) => (m < 1.5 ? 'pasa a cada minuto' : `pasa cada ${enHoras(Math.round(m))}`);
const metrosTx = (m) => (m >= 100 ? ` (${Math.round(m / 10) * 10} m)` : '');
const unir = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
function pasoHtml(p, i, ps, ia) {
  const bus = p.medio === 'bus',
    a =
      p.pieMin &&
      (p.mismaEst ? 'Sin salir de la estación, combinen' : `Caminen ${enHoras(Math.max(1, Math.round(p.pieMin)))}${metrosTx(p.pieM)}`);
  return `<li>${a ? `<div class="small mute">🚶 ${a} ${p.mismaEst ? `con la ${h(nomLinea(p))}` : `hasta ${paradaTx(p.sube)}`}</div>` : ''}
    <div>${chapa(p)} ${bus ? 'Tomen el' : 'Tomen la'} <b>${h(nomLinea(p))}</b> que dice <b>${h(p.direccion)}</b>${p.tambien.length ? ` <span class="small mute">(también sirve ${h(unir(p.tambien))})</span>` : ''}</div>
    ${p.otras.length ? `<div class="small">En esa parada también sirve${p.otras.length > 1 ? 'n' : ''} ${h(unir(p.otras))}.</div>` : ''}
    <div class="small mute">${cadaTx(p.cada)} · ${p.cada > 25 ? `cerca de las ${p.pasa}, miren el horario en la app Red` : `unos ${enHoras(Math.max(1, Math.round(p.min)))} de viaje`}</div>
    <div>Bajen en ${paradaTx(p.baja)}: ${p.paradas === 1 ? 'es la primera parada' : p.varia ? `son unas ${p.paradas} paradas, según el tren` : `son ${p.paradas} paradas`}${p.anterior ? `, la anterior es ${h(p.anterior)}` : ''}.</div>
    ${p.salida ? `<div class="small">Salgan a la calle por ${h(p.salida)}.</div>` : ''}
    <div class="small mute">${p.siguiente ? `Si llegan a ${h(p.siguiente)}, se pasaron.` : 'Es el final del recorrido.'}</div>
    ${ia ? `<div class="ia">${h(ia)}</div>` : ''}</li>`;
}
const pasosGuia = (v, ia) =>
  `<ol class="pasos guia">${v.pasos.map((p, i) => pasoHtml(p, i, v.pasos, ia && ia.pasos[i])).join('')}<li><div class="small mute">🚶 Caminen ${enHoras(Math.max(1, Math.round(v.pieFin)))}${metrosTx(v.pieFinM)} y llegan.</div></li></ol>`;
const resumen = (v) => v.pasos.map(chapa).join(' ');
function dibujar(t, u, R) {
  const g = u.gs[u.op],
    v = armar(R, g.s),
    vu = g.vu && armar(R, g.vu),
    n = nV(t),
    ia = g.ia;
  u.tramos = [
    { p: [[u.A.lat, u.A.lon], v.pasos[0].trazo[0]] },
    ...v.pasos.flatMap((p, i) => [...(i ? [{ p: [v.pasos[i - 1].trazo.at(-1), p.trazo[0]] }] : []), { p: p.trazo, color: p.color }]),
    { p: [v.pasos.at(-1).trazo.at(-1), [u.B.lat, u.B.lon]] },
  ];
  const f = u.cuando.slice(0, 10),
    // en cada botón, lo que esa opción tiene de distinto
    lineasDe = (x) => x.s.l.map(([k]) => R.lin[R.pat[k][0]][0]),
    distinto = (x, i) => {
      const otras = u.gs.filter((y) => y !== x).flatMap(lineasDe),
        l = lineasDe(x).filter((y) => !otras.includes(y));
      return l.length ? `Con ${unir(l)}` : `Opción ${i + 1}`;
    };
  return `${
    u.gs.length > 1
      ? `<div class="row">${u.gs.map((x, i) => `<button class="${i === u.op ? 'primary' : ''}" aria-pressed="${i === u.op}" data-a="guiaOp" data-id="${i}">${h(distinto(x, i))} · ${enHoras(armar(R, x.s).min)}</button>`).join('')}</div>`
      : ''
  }
    <div style="margin-top:8px">${resumen(v)} Unos <b>${enHoras(v.min)}</b> · <b>${fmt(v.costo * n, 'CLP')}</b>${n > 1 ? ` los ${n}` : ''}</div>
    <div class="small mute">Saliendo el ${fDate(f, { weekday: 'short', day: 'numeric', month: 'short' })} a las ${v.sale}, llegan cerca de las ${v.llega}. ${v.justo ? '<b class="neg">Van con lo justo: son los últimos servicios del día.</b>' : `Para ir así, salgan antes de las ${v.limite}.`}</div>
    ${pasosGuia(v, ia)}
    <div class="small"><b>Cómo se paga:</b> ${h(ia ? ia.pago : comoPagar(v))}</div>
    ${
      vu
        ? `<details><summary>La vuelta: ${vu.justo ? 'ojo, son los últimos servicios del día' : `salgan de allá antes de las ${vu.limite}`}</summary>${ia ? `<div class="ia">${h(ia.vuelta)}</div>` : ''}<div style="margin-top:8px">${resumen(vu)} Unos <b>${enHoras(vu.min)}</b> <span class="small mute">(calculado para las ${vu.sale})</span></div>${pasosGuia(vu)}</details>`
        : ''
    }
    ${ia && ia.consejos.length ? `<div class="small" style="margin-top:8px"><b>Consejos</b><ul style="margin:4px 0 0;padding-left:18px">${ia.consejos.map((x) => `<li>${h(x)}</li>`).join('')}</ul></div>` : ''}
    <div class="row" style="margin-top:10px">${ia ? '' : '<button class="primary" data-a="guiaIA">✨ Explicar con IA</button>'}<button data-a="guiaGuardar">${u.guardada ? '✓ Guardada' : '💾 Guardar en el viaje'}</button><button data-a="rutaDar">⇅ Al revés</button></div>
    <div id="guiaAv" class="small" role="status"></div>
    ${ia ? '<div class="small mute">Los textos con ✨ los escribió la IA (Claude). Si algo no coincide, valen los pasos calculados.</div>' : ''}
    <div class="small mute">${u.estimado ? 'Las caminatas están estimadas en línea recta. ' : ''}Recorridos oficiales de <a href="${FUENTE}" target="_blank" rel="noopener">Red Movilidad (DTPM) ↗</a>. Los tiempos son aproximados: no tienen en cuenta desvíos ni el tránsito del momento.</div>`;
}

/* ---- Guardadas en el viaje ---- */
const guiasDe = (t, c) => (t.guias || []).filter((x) => misma(x.c, c));
const guiasHtml = (t, c) => {
  const l = guiasDe(t, c);
  return l.length
    ? `<details style="margin-top:12px"><summary>Recorridos guardados (${l.length})</summary>${l.map((x) => `<div class="fila"><span class="grow">${h(x.de)} → ${h(x.a)}${x.g.ia ? ' ✨' : ''}</span><button data-a="guiaVer" data-id="${h(x.id)}">Ver</button><button data-a="guiaBorrar" data-id="${h(x.id)}" aria-label="Borrar el recorrido guardado">🗑️</button></div>`).join('')}</details>`
    : '';
};
const pt = ({ lat, lon, txt, aprox }) => ({ lat, lon, txt, ...(aprox ? { aprox } : {}) });
const redibujar = async (u) => {
  mostrar(u, dibujar(trip(), u, await cargarRed()));
  pintar();
};
const aviso = (tx, mal) => {
  const e = document.getElementById('guiaAv');
  if (e) {
    e.className = 'small' + (mal ? ' neg' : '');
    e.textContent = tx;
  }
};
const guardada = (t, u) => (t.guias || []).find((x) => x.id === u.guardada);
const A_GUIA = {
  guiaOp(d) {
    const u = actual();
    u.op = +d.id;
    u.guardada = '';
    redibujar(u);
    return false;
  },
  guiaIA(d, el) {
    const u = actual(),
      t = trip(),
      g = u.gs[u.op];
    if (!navigator.onLine) {
      aviso('Para la explicación hace falta internet. Los pasos de arriba sirven igual.', true);
      return false;
    }
    if (u.pidiendo) return false;
    u.pidiendo = true;
    el.disabled = true;
    aviso('Escribiendo la explicación… tarda unos segundos.');
    (async () => {
      try {
        const r = exigir(
          await pedir('asistente', {
            metodo: 'POST',
            cuerpo: { de: u.A.txt.slice(0, 120), a: u.B.txt.slice(0, 120), personas: nV(t), ida: g.s, vuelta: g.vu },
            limite: 58000,
          }),
        );
        g.ia = r.guia;
        const x = guardada(t, u);
        if (x) {
          x.g = g;
          save();
        }
        if (actual() !== u) return;
        await redibujar(u);
        if (r.quedan < 4) aviso(r.quedan ? `Hoy les quedan ${r.quedan} explicaciones.` : 'Fue la última explicación de hoy.');
      } catch (e) {
        if (actual() !== u) return;
        el.disabled = false;
        aviso(e.codigo ? e.message + '.' : 'No llegó la respuesta. Prueben de nuevo en un rato.', true);
      } finally {
        u.pidiendo = false;
      }
    })();
    return false;
  },
  guiaGuardar() {
    const u = actual(),
      t = trip();
    if (guardada(t, u)) return false;
    cargarRed().then((R) => {
      u.guardada = uid();
      t.guias = [
        ...(t.guias || []),
        { id: u.guardada, c: u.c, de: u.de, a: u.a, A: pt(u.A), B: pt(u.B), cuando: u.cuando, v: R.version, g: u.gs[u.op] },
      ];
      save();
      guardarRed().catch(() => {});
      u.html = dibujar(t, u, R);
      render();
      globo('✓ Quedó en «Recorridos guardados», también sin internet.');
    });
    return false;
  },
  guiaVer(d) {
    const t = trip(),
      x = (t.guias || []).find((y) => y.id === d.id);
    (async () => {
      let R;
      try {
        R = await cargarRed();
      } catch {
        globo('Para abrirlo la primera vez hace falta internet.');
        return;
      }
      const u = {
        viaje: t.id,
        c: V.city,
        de: x.de,
        a: x.a,
        modo: 'transit',
        A: x.A,
        B: x.B,
        cuando: x.cuando,
        gs: [x.g],
        op: 0,
        guardada: x.id,
      };
      // si después se publicaron otros recorridos, los guardados ya no valen
      u.html = R.version === x.v ? dibujar(t, u, R) : '<div class="neg">Los recorridos se actualizaron: vuelvan a calcularlo.</div>';
      poner(u);
      render();
      const o = document.getElementById('rOut');
      if (o) o.scrollIntoView({ block: 'start', behavior: 'smooth' });
    })();
    return false;
  },
  guiaBorrar(d) {
    confirmar({ titulo: '¿Borrar este recorrido guardado?', aceptar: 'Borrar', peligro: true }).then((si) => {
      if (!si) return;
      const t = trip();
      t.guias = (t.guias || []).filter((x) => x.id !== d.id);
      const u = actual();
      if (u && u.guardada === d.id) poner(null);
      save();
      render();
    });
    return false;
  },
};

export { A_GUIA, conGuia, cuandoIr, guardarRed, guiar, guiasHtml, lugarGuia };

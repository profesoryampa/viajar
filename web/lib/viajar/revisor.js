/* Hora de cada país y revisor del viaje: conexiones imposibles o justas, noches sin cama y fechas que no cierran. */
import { itemForm } from './captura';
import { volcar } from './combinar';
import { llegada, misma } from './conexiones';
import { cambios, estTx, horasRuta, hospDe, nochesTx, paradaId, relojLlegada, reservado, sugerir } from './dias';
import { $, S, V, h, save, trip } from './estado';
import { addDays, fDate, hoy, nDias } from './fechas';
import { enHoras, tripForm } from './formularios';
import { geoDe } from './inicio';
import { calcRuta, cargado, nochesForm, syncRuta } from './recorrido';
import { A } from './registro';
import { celRevisar } from './roamingver';
import { Traslados } from './traslados';
import { cuandoLlega, cuandoSale, globo, paisDe, viajes } from './uso';
import { itemTitle } from './vistas';

const ZONAS = {
  argentina: 'America/Argentina/Buenos_Aires',
  chile: 'America/Santiago',
  peru: 'America/Lima',
  bolivia: 'America/La_Paz',
  uruguay: 'America/Montevideo',
  paraguay: 'America/Asuncion',
  ecuador: 'America/Guayaquil',
  colombia: 'America/Bogota',
};
const zonaDe = (c) => {
  const g = c && geoDe(c);
  return ZONAS[paisDe(c)] || (g && g.tz) || null;
};
const relojes = {};
function desfase(z, ms) {
  // minutos respecto de UTC en ese momento
  const f =
    relojes[z] ||
    (relojes[z] = new Intl.DateTimeFormat('en-US', {
      timeZone: z,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }));
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 6e4);
}
// Momento real de una fecha y hora «de reloj» en una ciudad
function instante(fecha, hora, ciudad) {
  const z = zonaDe(ciudad);
  if (!z) return new Date(fecha + 'T' + hora + ':00');
  const u = Date.parse(fecha + 'T' + hora + ':00Z');
  let r = u - desfase(z, u) * 6e4;
  r = u - desfase(z, r) * 6e4;
  return new Date(r);
}
const dos = (n) => String(n).padStart(2, '0');
const aReal = (d, ciudad) =>
  instante(`${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`, `${dos(d.getHours())}:${dos(d.getMinutes())}`, ciudad);
const ahoraEn = (c) => {
  const z = zonaDe(c),
    ya = new Date();
  return z ? new Date(+ya + (desfase(z, +ya) + ya.getTimezoneOffset()) * 6e4) : ya;
};
const icsZ = (d) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

let revMemo = null; // se vacía en cada render
const olvidarRevision = () => {
  revMemo = null;
};
function revisar(t) {
  if (revMemo && revMemo.t === t) return revMemo.r;
  const r = [],
    vs = viajes(t).filter((x) => x.fecha),
    nom = (x) => `${x.origen} → ${x.destino}`,
    add = (n, id, corto, tx, extra) => r.push({ n, id, corto, tx, ...extra });
  const inter = (x) => {
    const ps = [x.origen, ...(x.escalas || []).map((e) => e.ciudad), x.destino].map(paisDe).filter(Boolean);
    return new Set(ps).size > 1;
  };
  const par = (id) => t.ruta && t.ruta.paradas.find((p) => p.id === id),
    f1 = (x) => fDate(x),
    quedar = (p, n) => ({
      tx: n ? `Quedarse ${nochesTx(n)} en ${p.ciudad}` : `Pasar por ${p.ciudad} sin dormir`,
      ok: `${p.ciudad}: ${n ? nochesTx(n) : 'de paso'}.`,
      auto: true,
      f() {
        p.noches = n;
        if (n) p.fijo = true;
        else delete p.fijo;
      },
    });
  // Tramos sin pasaje: se puede mover la hora supuesta
  const arreglo = (a, b) => {
    const pb = b.est && (par(b.par) || t.ruta.vuelta);
    return pb && pb.sale
      ? [
          {
            tx: `Salir de ${b.origen} después de llegar`,
            ok: 'Hora de salida corregida.',
            auto: true,
            f() {
              delete pb.sale;
            },
          },
        ]
      : [];
  };
  vs.forEach((a, i) => {
    const la = llegada(a),
      b = vs[i + 1],
      pa = par(a.par) || (t.ruta && t.ruta.vuelta.id === a.par ? t.ruta.vuelta : null);
    // Pasaje de bus sin hora de llegada: se estima, para no contar que llegan el mismo día
    if (a.hora && !la.hora && a.tipo !== 'avion') {
      const h = (pa && pa.dur) || horasRuta(a.origen, a.destino, a.tipo),
        e = h && relojLlegada(a.fecha, a.hora, a.origen, a.destino, h);
      if (e && e.fin > la.fecha)
        add('rojo', a.id, 'Llega otro día', `${nom(a)}: llegarían el ${f1(e.fin)}, no el ${f1(la.fecha)}.`, {
          por: `Sale a las ${a.hora} y son unas ${h} h de viaje: llegaría cerca de las ${e.l}. Confirmen la hora en el pasaje.`,
          fix: [
            {
              tx: `Llega el ${f1(e.fin)}`,
              ok: 'Fecha de llegada corregida.',
              auto: true,
              f() {
                a.fechaFin = e.fin;
              },
            },
          ],
        });
    }
    if (a.hora && la.hora) {
      const m = (cuandoLlega(a) - cuandoSale(a)) / 6e4,
        mx = a.tipo === 'avion' ? 36 : 48;
      if (m <= 0)
        add('rojo', a.id, 'Llega antes de salir', `${nom(a)}: con esos horarios llegaría antes de salir.`, {
          por: `Sale el ${f1(a.fecha)} a las ${a.hora} y figura llegando el ${f1(la.fecha)} a las ${la.hora}. Suele pasar cuando se llega al otro día.`,
          fix:
            m + 1440 > 0 && m + 1440 <= mx * 60
              ? [
                  {
                    tx: `Llega el ${f1(addDays(la.fecha, 1))}`,
                    ok: 'Fecha de llegada corregida.',
                    f() {
                      a.fechaFin = addDays(la.fecha, 1);
                    },
                  },
                ]
              : [],
        });
      else if (m > mx * 60)
        add('ama', a.id, 'Duración rara', `${nom(a)}: daría ${Math.round(m / 60)} horas de viaje.`, {
          por: `Sale el ${f1(a.fecha)} a las ${a.hora} y figura llegando el ${f1(la.fecha)} a las ${la.hora}.`,
          fix:
            m % 1440 > 0
              ? [
                  {
                    tx: `Llega el ${f1(addDays(la.fecha, -Math.floor(m / 1440)))}`,
                    ok: 'Fecha de llegada corregida.',
                    f() {
                      a.fechaFin = addDays(la.fecha, -Math.floor(m / 1440));
                    },
                  },
                ]
              : [],
        });
    }
    if (!a.hora && a.estado === 'pagado')
      add('ama', a.id, 'Pagado sin horario', `${nom(a)}: está pagado pero sin horario.`, {
        por: 'Sin la hora no puedo controlar si llegan a la conexión.',
        fix: [
          {
            tx: 'Cargar el horario',
            f() {
              itemForm(t, 'tramo', a);
              return false;
            },
          },
        ],
      });
    const za = zonaDe(a.origen),
      zb = zonaDe(a.destino);
    if (za && zb) {
      const u = Date.parse(a.fecha + 'T12:00Z'),
        d = desfase(zb, u) - desfase(za, u);
      if (d)
        add(
          'info',
          a.id,
          '',
          `En ${a.destino} hay ${enHoras(Math.abs(d))} ${d < 0 ? 'menos' : 'más'} que en ${a.origen}: cambien la hora al llegar.`,
        );
    }
    if (!b) return;
    if (!misma(a.destino, b.origen)) {
      add('ama', b.id, 'Falta un tramo', `Llegan a ${a.destino}, pero el viaje siguiente sale de ${b.origen}: falta cargar cómo van.`, {
        por: `Entre ${a.destino} y ${b.origen} no hay ningún tramo.`,
        fix: [
          {
            tx: `Cargar ${a.destino} → ${b.origen}`,
            f() {
              itemForm(t, 'tramo', null, { origen: a.destino, destino: b.origen, fecha: la.fecha });
              return false;
            },
          },
        ],
      });
      return;
    }
    const c = a.destino;
    if (b.fecha < la.fecha) {
      add('rojo', b.id, 'Sale antes de llegar', `${nom(b)} sale el ${fDate(b.fecha)}, pero recién llegan a ${c} el ${fDate(la.fecha)}.`, {
        por: `${nom(a)} llega el ${f1(la.fecha)}. ${cargado(b) ? 'La fecha del pasaje siguiente ya está cargada: hay que acortar las estadías anteriores o cambiar ese pasaje.' : 'La fecha del viaje siguiente quedó vieja.'}`,
        fix:
          b.estado === 'idea' && !b.codigo
            ? [
                {
                  tx: `Pasar ese viaje al ${f1(la.fecha)}`,
                  ok: 'Fecha corregida.',
                  f() {
                    const n = nDias(b.fecha, la.fecha);
                    if (b.fechaFin) b.fechaFin = addDays(b.fechaFin, n);
                    b.fecha = la.fecha;
                  },
                },
              ]
            : [],
      });
      return;
    }
    const hl = la.hora || (a.est && a.est.l),
      hs0 = b.hora || (b.est && b.est.s);
    if (hl && hs0 && (a.hora || a.est)) {
      const es = a.est || b.est,
        ap = es ? ' Es un cálculo aproximado, hasta que carguen los pasajes.' : '',
        m = Math.round((instante(b.fecha, hs0, b.origen) - instante(la.fecha, hl, c)) / 6e4),
        ant = (Traslados.ANT[b.tipo] || [30, 60])[inter(b) ? 1 : 0],
        cambio = a.tipo !== b.tipo ? 40 : 0,
        nec = ant + cambio;
      if (m < 0) {
        add('rojo', b.id, 'Sale antes de llegar', `${nom(b)} sale a las ${hs0}, antes de que lleguen a ${c} (${hl}).`, {
          por: es ? `${a.est ? `Llegarían a las ${hl}, ${estTx(a)}.` : ''}${ap}` : 'Los horarios cargados se pisan.',
          fix: es ? arreglo(a, b) : [],
        });
        return;
      }
      if (m < nec)
        add(
          m < nec / 2 ? 'rojo' : 'ama',
          b.id,
          m < nec / 2 ? 'No llegan a la conexión' : 'Conexión justa',
          `En ${c} tienen ${enHoras(m)} entre un viaje y otro. Conviene un mínimo de ${enHoras(nec)}: ${enHoras(ant)} para presentarse${cambio ? ` y unos ${cambio} min para cambiar de estación` : ''}.`,
          { por: ap.trim(), fix: es && m < nec / 2 ? arreglo(a, b) : [] },
        );
      else if (inter(a) && a.tipo !== 'avion' && m < 360)
        add(
          'ama',
          b.id,
          'Conexión con frontera',
          `${nom(a)} cruza una frontera y puede demorarse horas. Les quedan ${enHoras(m)} en ${c} antes de seguir: tengan un plan B.`,
          { por: ap.trim() },
        );
    }
    if (a.hora && la.hora && cuandoLlega(a) <= cuandoSale(a)) return; // primero hay que corregir esa llegada
    if (
      hl &&
      hl < '05:00' &&
      la.fecha < b.fecha &&
      !t.items.some((x) => x.clase === 'hospedaje' && misma(x.ciudad, c) && x.fecha && x.fecha < la.fecha && (x.fechaFin || '') >= la.fecha)
    )
      add('ama', a.id, 'Llegan de madrugada', `Llegan a ${c} a las ${hl} del ${f1(la.fecha)}, de madrugada.`, {
        por: `${a.est ? `Es ${estTx(a)}. Conviene elegir otra hora de salida o` : 'Conviene'} reservar el hospedaje desde la noche anterior.`,
      });
    // Noches sin cama
    const hs = t.items.filter(
      (x) => x.clase === 'hospedaje' && misma(x.ciudad, c) && x.fecha && (x.fechaFin || x.fecha) >= la.fecha && x.fecha <= b.fecha,
    );
    let sin = [];
    for (let d = la.fecha, k = 0; d < b.fecha && k < 90; d = addDays(d, 1), k++)
      if (!hs.some((x) => x.fecha <= d && (x.fechaFin || addDays(x.fecha, 1)) > d)) sin.push(d);
    const p = par(a.par),
      N = nDias(la.fecha, b.fecha),
      esVuelta = t.ruta && b.par === t.ruta.vuelta.id,
      sale = `${esVuelta ? 'la vuelta' : 'el viaje'} a ${b.destino} es el ${f1(b.fecha)}`;
    if (sin.length) {
      const n = sin.length,
        fin = addDays(sin[n - 1], 1),
        hx = hs.find((x) => x.fechaFin === sin[0]),
        res = hs.some(reservado),
        fix = [];
      const por = `Llegan a ${c} el ${f1(la.fecha)}${a.est ? ` (${estTx(a)})` : ''} y ${sale}: son ${nochesTx(N)}. ${hx ? `El hospedaje cargado cubre ${nochesTx(nDias(hx.fecha, hx.fechaFin))}, hasta el ${f1(hx.fechaFin)}` : p && p.noches === 0 ? 'Pero la parada figura de paso' : p && p.noches == null ? 'Pero falta definir la estadía' : 'No hay un hospedaje que cubra esas fechas'}.`;
      if (res)
        fix.push({
          tx: 'Cargar otro hospedaje',
          f() {
            itemForm(t, 'hospedaje', null, { ciudad: c, fecha: sin[0], fechaFin: fin });
            return false;
          },
        });
      else if (p) {
        fix.push(quedar(p, N));
        const lg = calcRuta(t),
          s = sugerir(t, lg),
          ch = cambios(lg, s);
        if (ch.length && !s.sobran && !s.faltan && !(ch.length === 1 && ch[0].p === p))
          fix.push({
            tx: `Repartir: ${ch.map((x) => `${x.a} ${s.noches[x.p.id]}`).join(', ')}`,
            ok: 'Noches repartidas.',
            f() {
              ch.forEach((x) => {
                x.p.noches = s.noches[x.p.id];
              });
            },
          });
      } else if (hx)
        fix.push({
          tx: `Extender el hospedaje al ${f1(fin)}`,
          ok: 'Hospedaje extendido.',
          auto: true,
          f() {
            hx.fechaFin = fin;
          },
        });
      add(
        n === 1 && a.sinHosp ? 'ama' : 'rojo',
        a.id,
        'Noches sin cama',
        `${n > 1 ? 'Faltan' : 'Falta'} ${nochesTx(n)} de hospedaje en ${c}: ${n > 1 ? `del ${f1(sin[0])} al ${f1(fin)}` : `la del ${f1(sin[0])}`}.`,
        { por, fix, p, hosp: { ciudad: c, fecha: sin[0], fechaFin: fin } },
      );
    }
    hs.forEach((x) => {
      const res = reservado(x),
        m = (tx, k) =>
          res
            ? []
            : p && !cargado(x)
              ? [quedar(p, N)]
              : [
                  {
                    tx,
                    ok: 'Fecha corregida.',
                    auto: true,
                    f() {
                      x[k] = k === 'fechaFin' ? b.fecha : la.fecha;
                      if (p) {
                        p.noches = N;
                        if (N) p.fijo = true;
                      }
                    },
                  },
                ],
        pr = res ? ' El hospedaje ya está reservado: hay que cambiarlo con el alojamiento.' : '';
      if (x.fechaFin && x.fechaFin > b.fecha)
        add(
          'rojo',
          x.id,
          'Fecha de salida',
          `${nDias(b.fecha, x.fechaFin) > 1 ? 'Sobran' : 'Sobra'} ${nochesTx(nDias(b.fecha, x.fechaFin))} de hospedaje en ${c}.`,
          {
            por: `El hospedaje va hasta el ${f1(x.fechaFin)}, pero ${sale}. Les corresponde${N === 1 ? '' : 'n'} ${nochesTx(N)}.${pr}`,
            fix: m(`Terminar el hospedaje el ${f1(b.fecha)}`, 'fechaFin'),
          },
        );
      if (x.fecha < addDays(la.fecha, -1))
        add('ama', x.id, 'Fecha de entrada', `El hospedaje en ${c} empieza antes de que lleguen.`, {
          por: `Empieza el ${f1(x.fecha)}, pero llegan el ${f1(la.fecha)}.${pr}`,
          fix: m(`Empezar el hospedaje el ${f1(la.fecha)}`, 'fecha'),
        });
    });
  });
  const pr = vs[0],
    ul = vs[vs.length - 1];
  if (pr && t.desde && pr.fecha < t.desde)
    add('ama', '', '', `El primer viaje es el ${fDate(pr.fecha)}, antes del inicio cargado (${fDate(t.desde)}).`, {
      fechas: true,
      por: 'La fecha de inicio del viaje no coincide con el primer pasaje.',
      fix: [
        {
          tx: `Empezar el viaje el ${fDate(pr.fecha)}`,
          ok: 'Inicio corregido.',
          auto: true,
          f() {
            t.desde = pr.fecha;
          },
        },
      ],
    });
  if (ul && t.hasta && llegada(ul).fecha > t.hasta) {
    const fu = llegada(ul).fecha,
      n = nDias(t.hasta, ul.fecha),
      p = vs.length > 1 && par(vs[vs.length - 2].par),
      fix = [];
    if (!cargado(ul) && n > 0 && p && p.noches - n > 0 && !reservado(hospDe(t, p.ciudad))) fix.push(quedar(p, p.noches - n));
    fix.push({
      tx: `Terminar el viaje el ${fDate(fu)}`,
      ok: 'Fecha de vuelta corregida.',
      auto: cargado(ul),
      f() {
        t.hasta = fu;
      },
    });
    add(cargado(ul) ? 'ama' : 'rojo', '', '', `Llegan de vuelta el ${fDate(fu)}, pero el viaje figura hasta el ${fDate(t.hasta)}.`, {
      fechas: true,
      fix,
      por: cargado(ul)
        ? 'El pasaje de vuelta llega después de la fecha final del viaje.'
        : (n > 0 ? `Las estadías cargadas suman ${nochesTx(n)} de más.` : `La vuelta llega después de esa fecha, ${estTx(ul)}.`) +
          (n > 0 && vs.length > 1 && vs[vs.length - 2].est
            ? ` A ${ul.origen} llegan el ${fDate(llegada(vs[vs.length - 2]).fecha)}, ${estTx(vs[vs.length - 2])}.`
            : ''),
    });
  }
  celRevisar(t).forEach((x) => add('ama', '', '', x.tx, { cel: true, por: x.por }));
  const f = hoy(),
    sh = vs.filter((x) => !x.hora && x.estado !== 'pagado' && x.fecha >= f);
  // lo que ya pasó no se avisa
  const fin = r.filter((x) => {
    const it = x.id && t.items.find((i) => i.id === x.id);
    return !it || (it.fechaFin || it.fecha) >= f || (x.hosp && x.hosp.fechaFin > f);
  });
  fin.sin = sh;
  revMemo = { t, r: fin };
  return fin;
}
const revGraves = (t) => revisar(t).filter((x) => x.n !== 'info');
function bRevisor(t) {
  const l = revGraves(t),
    a = l.filter((x) => x.n === 'rojo').length,
    b = l.length - a;
  if (!l.length) return '';
  return `<div class="card aviso ${a ? 'mal' : ''}"><button class="fila" data-a="tab" data-id="revisor"><span class="ico">🔎</span><span class="grow"><b>${[a ? `${a} problema${a > 1 ? 's' : ''}` : '', b ? `${b} cosa${b > 1 ? 's' : ''} para mirar` : ''].filter(Boolean).join(' y ')}</b><span class="small mute sub">${h(l[0].tx)}</span></span><span class="mute">›</span></button></div>`;
}
function tabRevisor(t) {
  const l = revisar(t),
    g = (n, ic, ti) => {
      const x = l.filter((y) => y.n === n);
      return x.length
        ? `<div class="card aviso ${n === 'rojo' ? 'mal' : n === 'info' ? 'inf' : ''}"><div class="eti">${ic} ${ti}</div>${x
            .map((y) => {
              const i = l.indexOf(y);
              return n === 'info'
                ? `<div class="fila">${h(y.tx)}</div>`
                : `<div class="rev"><b>${h(y.tx)}</b>${y.por ? `<div class="mute small" style="margin-top:4px"><b>Por qué:</b> ${h(y.por)}</div>` : ''}<div class="row" style="margin-top:10px">${(y.fix || []).map((f, k) => `<button class="${k ? '' : 'primary'}" data-a="revFix" data-id="${i}" data-k="${k}">${h(f.tx)}</button>`).join('')}<button class="ghost" data-a="revIr" data-id="${i}">${(y.fix || []).length ? 'Corregir a mano' : 'Ver y corregir'}</button></div></div>`;
            })
            .join('')}</div>`
        : '';
    };
  const ok = !l.some((x) => x.n !== 'info'),
    au = l.filter((x) => x.fix && x.fix[0] && x.fix[0].auto).length;
  return `${ok ? `<div class="card hero"><div class="gran">✅ Todo encaja</div><div class="mute">No encontré problemas en lo que está cargado.</div></div>` : ''}${au > 1 ? `<div class="card"><p>Hay ${au} problemas que puedo corregir ajustando noches y fechas a los pasajes cargados.</p><button class="primary" data-a="revTodo">🪄 Corregir los ${au}</button></div>` : ''}${g('rojo', '🔴', 'No cierra')}${g('ama', '🟡', 'Para mirar')}${g('info', '🕑', 'Cambios de hora')}
    ${l.sin.length ? `<div class="card"><div class="eti">🎫 Sin horario todavía</div><p class="small mute">Cárguenlos para que pueda controlar sus conexiones.</p>${l.sin.map((x) => `<button class="fila" data-a="editItem" data-id="${x.id}"><span class="grow">${itemTitle(x)}<span class="small mute sub">${fDate(x.fecha)}</span></span><span class="mute">Cargar ›</span></button>`).join('')}</div>` : ''}
    <p class="small mute">Controla los horarios con la hora de cada país. Los viajes sin pasaje se calculan con una duración aproximada. No conoce demoras, paros ni cierres de frontera: confirmen el día anterior.</p>`;
}
// Cada corrección guarda cómo estaba el viaje, para poder deshacerla
let antesRev = null;
const guardarAntes = (t) => {
  antesRev = { id: t.id, j: JSON.stringify(t) };
};
const avisoRev = (tx) => globo(`<span class="grow">✓ ${h(tx)}</span><button data-a="revDeshacer">Deshacer</button>`);
const A_REV = {
  revIr(d) {
    const t = trip(),
      x = revisar(t)[+d.id];
    if (!x) return false;
    if (x.fechas) {
      tripForm(t);
      return false;
    }
    if (x.cel) {
      V.tab = 'roaming';
      return;
    }
    if (x.hosp) {
      const p = x.p;
      if (p && !p.noches) nochesForm(t, p);
      else if (p) {
        V.tab = 'recorrido';
        V.ab.add(p.id);
        return;
      } else itemForm(t, 'hospedaje', null, x.hosp);
      return false;
    }
    return A.verItem({ id: x.id });
  },
  revFix(d) {
    const t = trip(),
      x = revisar(t)[+d.id],
      f = x && x.fix && x.fix[+d.k];
    if (!f) return false;
    guardarAntes(t);
    const r = f.f();
    if (r === false) {
      save();
      return false;
    }
    if (t.ruta) syncRuta(t);
    avisoRev(f.ok || 'Corregido.');
  },
  revTodo() {
    const t = trip();
    guardarAntes(t);
    let n = 0;
    for (; n < 12; n++) {
      revMemo = null;
      const x = revisar(t).find((x) => x.fix && x.fix[0] && x.fix[0].auto);
      if (!x) break;
      x.fix[0].f();
      if (t.ruta) syncRuta(t);
    }
    revMemo = null;
    avisoRev('Corregido: revisen cómo quedó.');
  },
  revDeshacer() {
    const t = antesRev && S.trips.find((x) => x.id === antesRev.id);
    if (t) volcar(t, JSON.parse(antesRev.j));
    antesRev = null;
    $('#globo').hidden = true;
  },
  noches(d) {
    const t = trip(),
      p = paradaId(d.id);
    guardarAntes(t);
    p.noches = +d.n;
    p.fijo = true;
    avisoRev(`${p.ciudad}: ${nochesTx(p.noches)}.`);
  },
};

export {
  A_REV,
  aReal,
  ahoraEn,
  avisoRev,
  bRevisor,
  desfase,
  dos,
  guardarAntes,
  icsZ,
  instante,
  olvidarRevision,
  revGraves,
  tabRevisor,
  zonaDe,
};

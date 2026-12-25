import { llegada } from './conexiones';
import { conv } from './cotizaciones';
import { enc, h } from './estado';
import { fmt, iso } from './fechas';
import { enHoras } from './formularios';
import { chkQuien, varios } from './pasajeros';
import { aReal, icsZ } from './revisor';
import { subteTras } from './subte';
import { Traslados } from './traslados';

/* ============ Check-in y traslado a la estación ============ */
const fHora = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const fDia = (d) => d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
const chkCuando = (c) => fDia(c.abre) + (c.soloDia ? '' : ' a las ' + fHora(c.abre));
const enDias = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
function chkHtml(t, it) {
  const c = Traslados.checkin(it),
    v = varios(t);
  if (!c) return '';
  return `<div class="tras">${c.hecho ? '✅ Check-in hecho' : c.abierto ? '<b class="pos">🟢 Check-in abierto</b>' : `🎫 Check-in: abre el <b>${chkCuando(c)}</b> (${enDias(c.dias)})`} <span class="mute small">· ${c.fuente}</span>
    ${v && (c.abierto || c.hecho) ? chkQuien(t, it) : ''}<div class="row">${c.hecho ? (v ? '' : `<button class="ghost" data-a="chkHecho" data-id="${it.id}">Marcar como pendiente</button>`) : c.abierto ? `${v ? '' : `<button data-a="chkHecho" data-id="${it.id}">Ya lo hice</button>`}<a class="small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${enc((c.emp || 'aerolínea') + ' check in online')}">Hacer el check-in ↗</a>` : `<a class="small" target="_blank" rel="noopener" href="${h(calLink(it, c))}">📅 Avisarme en Google Calendar ↗</a>`}</div></div>`;
}
const icsF = (d) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
const chkHoraAviso = (c) => {
  const d = new Date(c.abre);
  if (c.soloDia) d.setHours(9);
  return d;
};
function calLink(it, c) {
  const a = aReal(chkHoraAviso(c), it.origen),
    b = new Date(+a + 18e5);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${enc(`Hacer check-in ${it.origen} → ${it.destino}`)}&dates=${icsZ(a)}/${icsZ(b)}&details=${enc(`${it.notas || ''} · Vuelo ${fDia(c.vuelo)} ${it.hora || ''}`)}`;
}
// Avisos de check-in arriba de todo: abierto, o que abre en los próximos 3 días
function avisosChk(ts) {
  return ts
    .flatMap((t) => t.items.map((it) => ({ t, it, c: Traslados.checkin(it) })))
    .filter((x) => x.c && !x.c.hecho && (x.c.abierto || x.c.dias <= 3))
    .sort((a, b) => a.c.vuelo - b.c.vuelo)
    .map(
      ({ t, it, c }) =>
        `<div class="card aviso ${c.abierto ? 'ya' : ''} row"><span class="grow">${c.abierto ? '🟢 <b>Check-in abierto</b>' : `🔔 <b>El check-in abre ${enDias(c.dias)}</b> (${chkCuando(c)})`}: ${h(it.origen)} → ${h(it.destino)}, ${fDia(c.vuelo)}${it.hora ? ' ' + it.hora : ''}${it.eq ? '' : '. <b>Definan antes el equipaje:</b> después sale más caro.'}</span>${c.abierto ? (varios(t) ? chkQuien(t, it) : `<button data-a="chkHecho" data-id="${it.id}" data-t="${t.id}">Ya lo hice</button>`) : ''}</div>`,
    )
    .join('');
}
const cuantoAntes = (m) => (m % 60 ? `${m} min` : `${m / 60} h`);
function trasHtml(t, it, p) {
  if (!p)
    return (
      '<span class="mute small">🚕 No pude calcular cómo llegar a la estación. Indicá de dónde sale con <button class="ghost" data-a="trasEdit" data-id="' +
      it.id +
      '">este botón</button>.</span>'
    );
  const yaEsta = t.items.some((x) => x.de === it.id),
    ll = p.desde.paso && llegada(p.desde.paso),
    tarde = ll && ll.hora && p.salir && new Date(ll.fecha + 'T' + ll.hora) > p.salir;
  const uber = `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${p.desde.lat}&pickup[longitude]=${p.desde.lon}&pickup[nickname]=${enc(p.desde.txt)}&dropoff[latitude]=${p.est.lat}&dropoff[longitude]=${p.est.lon}&dropoff[nickname]=${enc(p.est.txt)}`;
  const maps = `https://www.google.com/maps/dir/?api=1&origin=${p.desde.lat},${p.desde.lon}&destination=${p.est.lat},${p.est.lon}&travelmode=transit`;
  if (p.pegado)
    return `📍 Ya están en ${h(p.est.txt)}. Preséntense ${cuantoAntes(p.antic)} antes. <button class="ghost" data-a="trasEdit" data-id="${it.id}">Cambiar</button>`;
  return `<div>🚕 <b>${h(p.desde.txt)}</b>${p.desde.conf ? '' : ' <span class="badge b-idea">a confirmar</span>'} → <b>${h(p.est.txt)}</b></div>
    <div>${p.km < 10 ? p.km.toFixed(1).replace('.', ',') : Math.round(p.km)} km · unos <b>${enHoras(p.min)}</b> en auto · Uber aprox. <b>${fmt(p.cmin, p.mon)} a ${fmt(p.cmax, p.mon)}</b>${p.mon !== t.moneda && conv(p.costo, p.mon, t.moneda) != null ? ` <span class="mute small">(≈ ${fmt(conv(p.costo, p.mon, t.moneda), t.moneda)})</span>` : ''}</div>
    ${p.salir ? `<div>⏰ Salgan a más tardar <b>${iso(new Date(p.salir.getFullYear(), p.salir.getMonth(), p.salir.getDate(), 12)) !== it.fecha ? 'el ' + fDia(p.salir) + ' ' : ''}a las ${fHora(p.salir)}</b> <span class="mute small">(presentarse ${cuantoAntes(p.antic)} antes, ${p.inter ? 'cruza frontera' : 'viaje nacional'})</span></div>` : '<div class="mute small">Cargá la hora de salida para saber a qué hora ir.</div>'}
    ${tarde ? `<div class="neg"><b>¡Ojo!</b> Llegan a las ${ll.hora}: no alcanza para presentarse con esa anticipación.</div>` : ''}
    ${p.est.nota ? `<div class="small mute">${h(p.est.nota)}</div>` : ''}${p.falla ? `<div class="small neg">No encontré «${h(p.falla)}» en el mapa: calculé desde otro punto. Probá con calle, número y ciudad.</div>` : ''}${p.est.malo ? `<div class="small neg">No encontré «${h(p.est.malo)}» en el mapa: usé la estación habitual.</div>` : ''}
    ${subteTras(t, it, p)}<div class="row"><button data-a="trasEdit" data-id="${it.id}">📍 ${p.desde.conf ? 'Cambiar' : 'Confirmar'} lugar de partida</button>${yaEsta ? '<span class="small mute">✓ sumado al presupuesto</span>' : `<button data-a="trasSumar" data-id="${it.id}">🚕 Vamos en Uber: sumar al presupuesto</button>`}<a class="small" target="_blank" rel="noopener" href="${h(uber)}">Ver en Uber ↗</a><a class="small" target="_blank" rel="noopener" href="${h(maps)}">En transporte público ↗</a></div>`;
}
let trasN = 0;
const nuevaTanda = () => ++trasN,
  tandaActual = (n) => n === trasN;

export { avisosChk, chkHoraAviso, chkHtml, cuantoAntes, fDia, fHora, nuevaTanda, tandaActual, trasHtml };

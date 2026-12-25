import { nV } from './calculos';
import { Equipaje } from './consejos';
import { eqPrecios } from './equipaje';
import { fmt, hoy } from './fechas';
import { Traslados } from './traslados';

/* ============ Equipaje de cada vuelo ============ */
const eqItem = (t, it) => t.items.find((x) => x.eqDe === it.id);
function eqHtml(t, it, inter) {
  if (it.fecha && it.fecha < hoy()) return '';
  const a = Equipaje.de(it),
    e = it.eq,
    n = nV(t),
    av = Equipaje.avisos(it, n, inter),
    c = eqItem(t, it),
    k = inter ? 'i' : 'd';
  const p = eqPrecios(a, it),
    q = it.estado === 'pagado' ? 1 : 0;
  const lim = !a
    ? '<div>No sé con qué aerolínea vuelan: cargala en la empresa o en las notas para ver los límites. Lo más común es que la tarifa básica incluya solo una mochila chica.</div>'
    : !a.m
      ? `<div>No tengo los límites de ${a.n} verificados: mirá tu reserva. Lo más común es que la tarifa básica incluya solo una mochila chica.</div>`
      : `<div>🎒 Tarifa básica: <b>1 mochila por persona</b>${a.p.cm ? ` de ${a.p.cm} cm` : ''}${a.p.kg ? `, hasta <b>${a.p.kg} kg</b>` : ''}</div>
      ${!e ? '' : `<div>🧳 De mano: ${a.m.cm} cm, hasta <b>${a.m[k]} kg</b> · Bodega: hasta <b>${a.b[k]} kg</b>${a.b.cm ? ' y ' + a.b.cm : ''}</div>`}
      ${p && av.length ? `<div>💰 Cada valija, desde ${fmt(Math.min(p.m[q], p.b[q]), p.mon)} ${q ? 'por la web' : 'al comprar el pasaje'} y ${fmt(Math.max(p.m[3], p.b[3]), p.mon)} en la puerta <span class="mute small">(orientativo)</span></div>` : ''}
      ${a.extra && e && e.bod ? `<div class="small mute">${a.extra}</div>` : ''}`;
  const comp = e
    ? [e.mano ? `${e.mano} de mano` : '', e.bod ? `${e.bod} de bodega` : ''].filter(Boolean).join(' + ') || 'solo mochila'
    : '';
  return `<div>${e ? (av.length ? '<b class="neg">⚠️ Equipaje: revisar</b>' : `✅ <b>Equipaje: ${comp}</b>`) : '<b class="neg">⚠️ Equipaje sin confirmar</b>'} <span class="mute small">${a ? '· ' + a.n + (a.fte ? ', ' + a.fte : '') : ''}</span></div>
    ${av.map((x) => `<div class="neg">${x}</div>`).join('')}${e && !e.mano && !e.bod && !av.length ? `<div>🎒 ${a && a.p ? `Una por persona, incluida en el pasaje${a.p.kg ? `: hasta <b>${a.p.kg} kg</b>` : ''}${a.p.cm ? ` y ${a.p.cm} cm` : ''}.` : 'Una por persona: miren el límite en la reserva.'}</div>` : lim}
    ${inter && (it.escalas || []).length && (!e || e.bod) ? '<div class="small mute">Si despachan valija: pregunten en el mostrador dónde se retira. Al entrar al país suele haber que pasarla por Aduana en la primera escala y volver a despacharla.</div>' : ''}
    <div class="row">${e ? `<button data-a="eqEdit" data-id="${it.id}">🧳 ${e.mano || e.bod ? 'Cambiar equipaje' : 'Agregar valija'}</button>` : `<button class="primary" data-a="eqSolo" data-id="${it.id}">🎒 Solo mochila, ya incluida</button><button data-a="eqEdit" data-id="${it.id}">🧳 Llevamos valija</button>`}${c ? `<span class="small mute">✓ ${fmt(c.opciones[0].precio, c.opciones[0].moneda)} en el presupuesto</span>` : ''}${a ? `<a class="small" target="_blank" rel="noopener" href="${a.web}">Reglas de ${a.n} ↗</a>` : ''}</div>`;
}
async function loadEq(t) {
  for (const it of t.items) {
    const el = () => document.querySelector(`[data-eq="${it.id}"]`);
    if (!el()) continue;
    let inter = false;
    try {
      inter = await Traslados.internacional(it);
    } catch {}
    if (el()) el().innerHTML = eqHtml(t, it, inter);
  }
}

export { eqItem, loadEq };

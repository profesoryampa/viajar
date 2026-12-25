/* Vuelos (o buses) con escalas: cada parte del viaje con su fecha, su horario y la espera entre una y otra. */
import { llegada } from './conexiones';
import { TIPOS, V, h, save } from './estado';
import { addDays, fDate } from './fechas';
import { enHoras, espera, nEsc } from './formularios';
import { instante } from './revisor';
import { render } from './vistas';

function partesDe(it) {
  if (!nEsc(it)) return [];
  const fin = llegada(it),
    cod = ((it.notas || '').match(/\b[A-Z][A-Z0-9] ?\d{3,4}\b/g) || []).map((x) => x.replace(' ', '')),
    L = [];
  let f = it.fecha || '',
    ult = '';
  const paso = (x) => {
    if (x && ult && x < ult && f) f = addDays(f, 1);
    if (x) ult = x;
    return f;
  };
  const ps = [{ ciudad: it.origen, sale: it.hora || '' }, ...it.escalas, { ciudad: it.destino, llega: fin.hora }];
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[i],
      b = ps[i + 1],
      fs = paso(a.sale),
      fl = paso(b.llega);
    L.push({
      de: a.ciudad,
      a: b.ciudad,
      sale: a.sale || '',
      llega: b.llega || '',
      fs,
      fl: i === ps.length - 2 && fin.fecha > fl ? fin.fecha : fl,
      cod: cod.length === ps.length - 1 ? cod[i] : '',
      esc: i < ps.length - 2 ? b : null,
    });
  }
  return L;
}
const viaDe = (it) => (nEsc(it) ? [it.origen, ...it.escalas.map((e) => e.ciudad), it.destino].map(h).join(' → ') : '');
const diaCorto = (f) => fDate(f, { weekday: 'short', day: 'numeric', month: 'short' });
function parteHtml(it, p, dia) {
  const ya = p.fl && p.llega && instante(p.fl, p.llega, p.a) <= new Date(),
    m = p.esc && espera(p.esc);
  return `<div class="parte ${ya ? 'ya' : ''}"><span aria-hidden="true">${ya ? '✓' : TIPOS[it.tipo].split(' ')[0]}</span><span class="grow"><b>${p.sale || '—'}</b> ${h(p.de)} → <b>${p.llega || '—'}</b> ${h(p.a)}${p.fl > dia ? ` <span class="mas1">del ${diaCorto(p.fl)}</span>` : ''}${p.cod ? ` <span class="mute small">· ${p.cod}</span>` : ''}</span></div>
    ${p.esc ? `<div class="espera small mute">Escala en ${h(p.a)}${m != null ? `: ${enHoras(m)} de espera` : ''}${m != null && m < 75 && it.tipo === 'avion' ? ' <b class="neg">(muy justa)</b>' : ''}${p.esc.cambio ? ` · <b class="neg">cambian de aeropuerto: ${h(p.esc.cambio)}</b>` : ''}</div>` : ''}`;
}
// Detalle completo, separado por día cuando el viaje pasa la medianoche
function escDet(it) {
  const L = partesDe(it);
  if (!L.length) return '';
  const varios = it.fecha && L[L.length - 1].fl > it.fecha;
  let d = '';
  return `<div class="partes">${L.map((p) => {
    const c = varios && p.fs !== d ? `<div class="eti">${diaCorto(p.fs)}</div>` : '';
    d = p.fs;
    return c + parteHtml(it, p, p.fs);
  }).join('')}</div>`;
}
// En el itinerario, lo que sigue después de la medianoche aparece en su propio día
function sigueOtroDia(it) {
  const L = partesDe(it);
  if (!it.fecha || !L.length) return [];
  const fin = L[L.length - 1],
    dias = [...new Set(L.flatMap((p) => [p.fs, p.fl]))].filter((f) => f > it.fecha).sort();
  return dias.map((f) => {
    const ps = L.filter((p) => p.fs === f),
      ll = L.find((p) => p.fl === f && p.fs < f);
    return {
      f,
      html: `<div class="card item"><button class="res" data-a="abrirVia" data-id="${it.id}"><span class="grow"><span class="tit">${TIPOS[it.tipo].split(' ')[0]} <b>${ps.length ? 'Sigue el viaje' : 'Llegan'} a ${h(it.destino)}</b></span>
      ${ll ? `<span class="small sub mute">${ll.llega || ''} llegan a ${h(ll.a)}${ll.esc && espera(ll.esc) != null ? ` · ${enHoras(espera(ll.esc))} de espera` : ''}</span>` : ''}
      ${ps.map((p) => `<span class="sub">${p.sale || '—'} ${h(p.de)} → ${p.llega || '—'} ${h(p.a)}${p.cod ? ` <span class="mute small">· ${p.cod}</span>` : ''}${p.esc && espera(p.esc) != null ? ` <span class="mute small">· ${enHoras(espera(p.esc))} de espera</span>` : ''}</span>`).join('')}
      ${fin.fl === f && fin.llega ? `<span class="small sub pos">🏁 ${fin.llega} en ${h(it.destino)}</span>` : ''}</span></button></div>`,
    };
  });
}
const A_ESC = {
  abrirVia(d) {
    V.ab.add(d.id);
    save();
    render();
    const e = document.querySelector(`[data-item="${d.id}"]`);
    if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return false;
  },
};

export { A_ESC, escDet, partesDe, sigueOtroDia, viaDe };

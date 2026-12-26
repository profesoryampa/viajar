/* Salas VIP en pantalla: una línea en cada vuelo y la sección «Salas VIP» con todo el viaje y las condiciones de cada tarjeta */
import { nV, sorted } from './calculos';
import { partesDe } from './escalas';
import { h } from './estado';
import { hoy } from './fechas';
import { enHoras } from './formularios';
import { diaSem } from './hospedaje';
import { PASES_BANCO, PASES_PP, PASES_VISA, conQue, puntosSala } from './salas';
import { paisDe } from './uso';

const vuelos = (t) => sorted(t.items).filter((x) => x.clase === 'tramo' && x.tipo === 'avion');
const sale = (a, b) => {
  const x = paisDe(a),
    y = paisDe(b);
  return x && y ? x !== y : null;
};
const puntosDe = (it) => {
  const L = partesDe(it);
  return puntosSala(
    (L.length ? L : [{ de: it.origen, a: it.destino, sale: it.hora || '', llega: '' }]).map((p) => ({ ...p, inter: sale(p.de, p.a) })),
  );
};
const enlace = (u, tx) => `<a class="small" target="_blank" rel="noopener" href="${h(u)}">${tx} ↗</a>`;
const antesDe = (hora, hs) => {
  const m = (+hora.slice(0, 2) * 60 + +hora.slice(3, 5) - hs * 60 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
// En una escala corta, y más si hay que hacer Migraciones, la sala casi no se aprovecha
const apurado = (p) => p.espera != null && p.espera < (p.entra ? 180 : 90);
const enlaceDe = (p) =>
  p.est === 'no'
    ? ''
    : `<div>${p.est === 'nose' ? enlace('https://www.prioritypass.com/es-LA/airport-lounges', 'Buscador de Priority Pass') : enlace(p.web, p.est === 'cerrada' ? 'Ver si ya reabrió' : 'Horarios en la web de la sala')}</div>`;
function puntoHtml(p) {
  const ok = p.est === 'hay' && p.salas.some((s) => s.abierta);
  const det =
    p.est === 'hay'
      ? `<ul>${p.salas.map((s) => `<li><b>${s.n}</b>, ${s.d}. ${s.h ? `De ${s.h[0]} a ${s.h[1]}` : 'Abierta las 24 horas'}${s.abierta ? '' : ' <b class="neg">(cerrada a esa hora)</b>'}.</li>`).join('')}</ul>
      ${p.desde && p.sale ? `<div>Los dejan entrar desde ${p.desde} horas antes del vuelo: a las <b>${antesDe(p.sale, p.desde)}</b>.</div>` : ''}
      ${p.banco ? '<div>Sirven también las American Express Platinum, Black e Icon de los bancos argentinos.</div>' : ''}
      ${apurado(p) ? `<div class="neg">La escala es de ${enHoras(p.espera)}${p.entra ? ' y ahí entran al país: primero van Migraciones, las valijas y Aduana' : ''}. Casi no les va a quedar tiempo.</div>` : ''}
      ${p.paga ? `<div class="mute">Sin pase, la entrada cuesta ${p.paga} por persona.</div>` : ''}`
      : `<div>${p.est === 'nose' ? 'No tengo datos de este aeropuerto. Búsquenlo en la app de Visa o en el buscador de Priority Pass.' : p.tx}</div>`;
  return `<details><summary>🛋️ <b>Sala VIP en ${h(p.ciudad)}</b>${p.escala ? ' (escala)' : ''}: <span class="${ok ? 'pos' : 'mute'}">${conQue(p)}</span></summary>
    <div class="small">${det}${enlaceDe(p)}</div></details>`;
}
// En la tarjeta del vuelo, solo los aeropuertos de los que hay datos
function salaHtml(it) {
  if (it.tipo !== 'avion' || (it.fecha && (it.fechaFin || it.fecha) < hoy())) return '';
  const l = puntosDe(it).filter((p) => p.est !== 'nose');
  return l.length
    ? `<div class="tras salas">${l.map((p) => puntoHtml(p)).join('')}<div class="row"><button data-a="tab" data-id="salas">💳 Qué tarjetas sirven</button></div></div>`
    : '';
}
const listaPases = (l) =>
  `<ul>${l.map(([n, c, d, u]) => `<li><b>${n}</b>: ${/^\d+$/.test(c) ? `${c} pases por año` : c}.${d ? ' ' + d : ''} ${enlace(u, 'Ver')}</li>`).join('')}</ul>`;
function tabSalas(t) {
  const vs = vuelos(t),
    todos = vs.flatMap(puntosDe),
    n = nV(t);
  const donde = (k) => {
    const l = todos.filter((p) => p.est === 'hay' && p[k] && p.salas.some((s) => s.abierta));
    return l.length ? l.map((p) => h(p.ciudad) + (apurado(p) ? ' (escala muy corta)' : '')).join(', ') : 'en ninguno';
  };
  return `<p class="mute">En qué aeropuertos de este viaje hay sala VIP y qué piden Visa y American Express para entrar sin pagar.</p>
    ${
      vs.length
        ? `<div class="card salas"><h2>En este viaje</h2><div>💳 <b>Visa:</b> ${donde('visa')}</div><div>💳 <b>American Express con Priority Pass:</b> ${donde('pp')}</div><div>💳 <b>American Express de un banco:</b> ${donde('banco')}</div>
        ${n > 1 ? `<div class="small mute">Cada persona gasta un pase: son ${n} por entrada.</div>` : ''}</div>
      <div class="colum">${vs
        .map(
          (it) =>
            `<div class="card salas"><div class="small mute">✈️ ${it.fecha ? diaSem(it.fecha) + ' · ' : ''}${h(it.origen)} → ${h(it.destino)}</div>${puntosDe(
              it,
            )
              .map((p) => puntoHtml(p))
              .join('')}</div>`,
        )
        .join('')}</div>`
        : '<div class="card mute">En este viaje no hay vuelos cargados. Los aeropuertos aparecen solos cuando agregan uno.</div>'
    }
    <div class="colum">
    <div class="card salas"><h2>Con Visa</h2><div>Se entra con la app <b>Visa Airport Companion</b>. Suele venir con las <b>Signature y Black</b>. Con la Platinum depende del banco: puede no traer pases sin cargo.</div>
      <ul><li>Bajen la app, registren la tarjeta y miren cuántos pases les quedan.</li><li>Busquen ahí el aeropuerto: es la lista que vale.</li><li>En la sala muestran el código de la app, el documento y la tarjeta de embarque.</li><li>Sin pases, la app cobra la entrada: Galicia informa entre US$ 32 y 49 por persona, según la sala.</li></ul>
      <details><summary>Cuántos pases da cada banco</summary>${listaPases(PASES_VISA)}<div class="small mute">Si su banco no está, el número figura en la app.</div></details></div>
    <div class="card salas"><h2>Con American Express</h2><div>Depende de <b>quién emitió la tarjeta</b>.</div>
      <div class="fform"><b>La emitió American Express</b><div>Entran con <b>Priority Pass</b>, que sirve en Argentina, Chile y Perú. No viene activado: pidan la membresía antes de viajar.</div>${listaPases(PASES_PP)}</div>
      <div class="fform"><b>La emitió un banco</b><div>Los pases son para las salas <b>AMAE Lounge</b>, en vuelos dentro de Argentina. En Chile y Perú no sirven.</div>
      <details><summary>Cuántos pases da cada una</summary>${listaPases(PASES_BANCO)}</details>
      <div class="small">Piden la tarjeta, el documento, el check-in hecho y las valijas despachadas. Quien es titular tiene que estar presente y haber usado la tarjeta en los últimos 12 meses.</div></div></div>
    <div class="card salas"><h2>Antes de ir</h2><ul><li>Los pases son <b>por año calendario</b>: en enero se renuevan.</li><li>Las condiciones de American Express que revisé valen hasta el 31/12/2026. <b>Confirmen las de 2027</b> con la tarjeta.</li><li>Tener pase no asegura el lugar: si la sala está llena, hay que esperar.</li><li>Si no tienen pases, pagar la entrada suele costar más que comer en el aeropuerto.</li></ul></div></div>
    <p class="small mute">Revisado el 26/12/2026 en las webs de las salas, las tarjetas y los bancos. Horarios y condiciones cambian: vuelvan a mirarlos la semana antes de viajar.</p>`;
}

export { salaHtml, tabSalas };

/* Formulario de equipaje: con los límites y precios de la aerolínea, solo hay que elegir cuántas valijas y cuándo se pagan. */
import { item } from './acciones';
import { nV } from './calculos';
import { Equipaje } from './consejos';
import { conv } from './cotizaciones';
import { $, h, save, trip, uid } from './estado';
import { fmt, hoy } from './fechas';
import { monOpts } from './formularios';
import { cruza, globo, paisDe } from './uso';
import { eqItem } from './valijas';
import { render } from './vistas';

const EQ_CUANDO = ['Junto con el pasaje', 'Por la web, después de comprar', 'En el mostrador del aeropuerto', 'En la puerta de embarque'];
const eqPrecios = (a, it) => (a && a.$ && a.$[cruza(it) ? 'inter' : paisDe(it.origen)]) || null;
const eqSuma = (p, s) => (p && s.c >= 0 ? s.mano * p.m[s.c] + s.bod * p.b[s.c] : null);
let eqS = null; // lo que se está eligiendo
function eqForm(t, it) {
  const e = it.eq || {},
    c = eqItem(t, it),
    o = c && c.opciones[0],
    pag = it.estado === 'pagado';
  eqS = {
    id: it.id,
    pag,
    mano: e.mano || 0,
    bod: e.bod || 0,
    c: e.mano || e.bod ? (e.c ?? (c ? (pag ? 1 : 0) : -1)) : pag ? 1 : 0,
    pago: !!c && c.estado === 'pagado',
    costo: o && !e.auto ? o.precio : '',
    mon: o ? o.moneda : '',
    kgP: e.kgP || '',
    kgM: e.kgM || '',
    kgB: e.kgB || '',
    ver: false,
  };
  if (eqS.pag && eqS.c === 0) eqS.c = 1;
  eqVer();
}
function eqLeer() {
  const f = $('#dlg form');
  if (!f) return;
  for (const k of ['costo', 'kgP', 'kgM', 'kgB'])
    if (f.elements[k]) eqS[k] = f.elements[k].value === '' ? '' : Math.max(0, +f.elements[k].value || 0);
  if (f.elements.mon) eqS.mon = f.elements.mon.value;
  if (f.elements.pago) eqS.pago = f.elements.pago.checked;
  const r = f.querySelector('[name=c]:checked');
  if (r) eqS.c = +r.value;
  const d = f.querySelector('details');
  if (d) eqS.ver = d.open;
}
function eqVer() {
  const t = trip(),
    it = t.items.find((x) => x.id === eqS.id),
    a = Equipaje.de(it),
    p = eqPrecios(a, it),
    k = cruza(it) ? 'i' : 'd',
    n = nV(t),
    s = eqS,
    hay = s.mano + s.bod > 0,
    dlg = $('#dlg');
  const pl = (x) => fmt(x, p.mon),
    enT = (x) => (p.mon === t.moneda ? '' : ` <span class="mute small">≈ ${fmt(conv(x, p.mon, t.moneda), t.moneda)}</span>`),
    ix = s.c >= 0 ? s.c : s.pag ? 1 : 0;
  const cont = (
    q,
    ic,
    ti,
    sub,
    pr,
    max,
  ) => `<div class="fila cont"><span class="ico">${ic}</span><span class="grow"><b>${ti}</b><span class="small mute sub">${sub}${pr ? ` · desde ${pl(pr)} cada una` : ''}</span></span>
    <button type="button" data-a="eqMas" data-k="${q}" data-n="-1" aria-label="Quitar ${ti}" ${s[q] ? '' : 'disabled'}>−</button><b class="num">${s[q]}</b><button type="button" data-a="eqMas" data-k="${q}" data-n="1" aria-label="Sumar ${ti}" ${s[q] < max ? '' : 'disabled'}>+</button></div>`;
  const lim = (x, d) =>
    [x && x[k] ? `hasta ${x[k]} kg` : '', x && x.cm && d ? x.cm + (/sumando/.test(x.cm) ? '' : ' cm') : ''].filter(Boolean).join(' · ') ||
    'mirá el límite en tu reserva';
  const op = EQ_CUANDO.map((tx, i) => ({ tx, i })).filter((x) => !(x.i === 0 && s.pag)),
    tot = eqSuma(p, s),
    peor = p ? eqSuma(p, { ...s, c: 3 }) : 0;
  const junta = p && s.mano > 1 && p.b[ix] < s.mano * p.m[ix] && s.bod === 0;
  const arriba = dlg.open ? dlg.scrollTop : 0;
  dlg.innerHTML = `<form><h2>🧳 ${h(it.origen)} → ${h(it.destino)}</h2>
    ${a ? `<div class="small mute">${a.n}${a.fte ? ' · ' + a.fte : ''}</div>` : `<label for="eqAero">¿Con qué aerolínea vuelan?</label><select id="eqAero" name="aero"><option value="">Elegir…</option>${Equipaje.AERO.map((x) => `<option>${x.n}</option>`).join('')}</select>`}
    <div class="incl">🎒 <span><b>Una mochila chica por persona${a && a.p ? ' ya está incluida' : ': suele estar incluida'}</b>${a && a.p ? `<span class="small sub">${[a.p.kg ? `Hasta ${a.p.kg} kg` : '', a.p.cm ? a.p.cm + ' cm' : ''].filter(Boolean).join(' · ')}. Va bajo el asiento.</span>` : ''}</span></div>
    <div class="eti" style="margin-top:14px">¿Llevan algo más?</div>
    ${cont('mano', '🧳', 'Valija de mano', lim(a && a.m, true), p && p.m[ix], n)}
    ${cont('bod', '🛄', 'Valija de bodega', lim(a && a.b), p && p.b[ix], a && a.n === 'JetSMART' ? 5 * n : 9)}
    ${junta ? `<div class="sug">💡 <span class="grow">Una de bodega de ${a.b[k]} kg para compartir sale ${pl(p.b[ix])}; ${s.mano} de mano, ${pl(s.mano * p.m[ix])}.</span></div>` : ''}
    ${
      hay
        ? `<div class="eti" style="margin-top:14px">¿Cuándo lo pagan?</div>
      ${p ? op.map((x) => `<label class="opc ${s.c === x.i ? 'on' : ''}"><input type="radio" name="c" value="${x.i}" ${s.c === x.i ? 'checked' : ''}><span class="grow">${x.tx}</span><b>${pl(eqSuma(p, { ...s, c: x.i }))}</b></label>`).join('') : ''}
      <label class="opc ${s.c < 0 ? 'on' : ''}"><input type="radio" name="c" value="-1" ${s.c < 0 ? 'checked' : ''}><span class="grow">Ya está incluido en el precio del pasaje</span></label>
      ${p ? '' : `<label class="opc ${s.c >= 0 ? 'on' : ''}"><input type="radio" name="c" value="${s.pag ? 1 : 0}" ${s.c >= 0 ? 'checked' : ''}><span class="grow">Se paga aparte</span></label>`}
      ${
        s.c >= 0
          ? `${p ? `<div class="tot">Total aproximado: <b>${pl(tot)}</b>${enT(tot)}${peor > tot ? `<span class="small sub">Se ahorran ${pl(peor - tot)} frente a pagarlo en la puerta.</span>` : ''}</div>` : `<div class="f2"><div><label>Costo total</label><input name="costo" type="number" step="any" min="0" inputmode="decimal" value="${s.costo}"></div><div><label>Moneda</label><select name="mon">${monOpts.map(([v, x]) => `<option value="${v}" ${v === (s.mon || t.moneda) ? 'selected' : ''}>${h(x)}</option>`).join('')}</select></div></div>`}
        <label class="chk"><input type="checkbox" name="pago" ${s.pago ? 'checked' : ''}> Ya lo pagamos</label>`
          : ''
      }`
        : ''
    }
    <details class="agr" ${s.ver ? 'open' : ''}><summary>Más datos (opcional)</summary>
      ${p && hay && s.c >= 0 ? `<div class="f2"><div><label>Precio real, si es otro</label><input name="costo" type="number" step="any" min="0" inputmode="decimal" value="${s.costo}" placeholder="${tot}"></div><div><label>Moneda</label><select name="mon">${monOpts.map(([v, x]) => `<option value="${v}" ${v === (s.mon || p.mon) ? 'selected' : ''}>${h(x)}</option>`).join('')}</select></div></div>` : ''}
      <p class="small mute">Si pesan el equipaje, anoten el más pesado de cada tipo y aviso si se pasa.</p>
      <div class="f3">${[['kgP', 'Mochila'], ...(s.mano ? [['kgM', 'De mano']] : []), ...(s.bod ? [['kgB', 'Bodega']] : [])].map(([q, l]) => `<div><label>${l} (kg)</label><input name="${q}" type="number" step="any" min="0" inputmode="decimal" value="${s[q]}"></div>`).join('')}</div></details>
    ${p ? '<p class="small mute">Son precios «desde»: pueden variar según la ruta, la fecha y la disponibilidad.</p>' : ''}
    <div class="row" style="margin-top:12px;justify-content:flex-end"><button type="button" data-a="close">Cancelar</button><button class="primary">${hay ? 'Guardar' : 'Viajamos solo con mochila'}</button></div></form>`;
  const f = dlg.querySelector('form');
  f.onchange = (ev) => {
    const q = ev.target.name;
    if (q === 'aero') {
      it.aero = ev.target.value;
      save();
      eqLeer();
      eqVer();
    } else if (q === 'c' || q === 'pago') {
      eqLeer();
      if (q === 'c' && p) eqS.costo = '';
      eqVer();
    }
  };
  f.onsubmit = (ev) => {
    ev.preventDefault();
    eqLeer();
    eqGuardar(t, it, p);
    save();
    dlg.close();
    render();
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = arriba;
}
function eqGuardar(t, it, p) {
  const s = eqS,
    x = eqItem(t, it),
    v = (k) => (s[k] === '' ? null : s[k]),
    real = s.costo !== '' && s.costo > 0,
    auto = !!p && !real,
    costo = s.mano + s.bod && s.c >= 0 ? (real ? s.costo : eqSuma(p, s)) : 0,
    mon = auto ? p.mon : s.mon || (p ? p.mon : t.moneda);
  it.eq = {
    mano: s.mano,
    bod: s.bod,
    c: s.mano + s.bod ? s.c : undefined,
    auto,
    kgP: v('kgP'),
    kgM: s.mano ? v('kgM') : null,
    kgB: s.bod ? v('kgB') : null,
  };
  if (!costo) {
    t.items = t.items.filter((y) => y.eqDe !== it.id);
    return;
  }
  let y = x;
  if (!y) {
    y = { id: uid(), eqDe: it.id, clase: 'actividad', ciudad: '', hora: '', notas: '', porPersona: false, paga: 'antes' };
    t.items.push(y);
  }
  const id = y.opciones && y.opciones[0] ? y.opciones[0].id : uid();
  const ant = y.opciones && y.opciones[0];
  if (ant && (ant.precio !== costo || ant.moneda !== mon)) delete y.cobro;
  Object.assign(y, {
    nombre: `Equipaje ${it.origen} → ${it.destino}`,
    fecha: it.fecha,
    estado: s.pago ? 'pagado' : 'idea',
    elegida: id,
    opciones: [
      { id, proveedor: 'Equipaje', precio: costo, moneda: mon, link: '', nota: auto && !s.pago ? 'Precio «desde», aproximado' : '' },
    ],
  });
}
const A_EQ = {
  // Solo mochila: va incluida, así que alcanza con un toque
  eqSolo(d) {
    const t = trip(),
      it = item(d.id),
      solo = (x) => {
        x.eq = { mano: 0, bod: 0, kgP: null, kgM: null, kgB: null };
        t.items = t.items.filter((y) => y.eqDe !== x.id);
      };
    solo(it);
    const n = t.items.filter((x) => x.clase === 'tramo' && x.tipo === 'avion' && !x.eq && (!x.fecha || x.fecha >= hoy())).length;
    globo(
      `<span class="grow">✓ Solo mochila en ${h(it.origen)} → ${h(it.destino)}.</span>${n ? `<button data-a="eqSoloTodos">${n > 1 ? `Igual en los otros ${n} vuelos` : 'Igual en el otro vuelo'}</button>` : ''}`,
    );
  },
  eqSoloTodos() {
    trip().items.forEach((x) => {
      if (x.clase === 'tramo' && x.tipo === 'avion' && !x.eq && (!x.fecha || x.fecha >= hoy()))
        x.eq = { mano: 0, bod: 0, kgP: null, kgM: null, kgB: null };
    });
    globo('✓ Solo mochila en todos los vuelos.');
  },
  eqMas(d) {
    eqLeer();
    eqS[d.k] = Math.max(0, eqS[d.k] + +d.n);
    const it = item(eqS.id);
    if (eqPrecios(Equipaje.de(it), it)) eqS.costo = '';
    eqVer();
    const b = document.querySelector(`#dlg [data-k="${d.k}"][data-n="${d.n}"]`);
    if (b && !b.disabled) b.focus({ preventScroll: true });
    return false;
  },
};

export { A_EQ, eqForm, eqPrecios };

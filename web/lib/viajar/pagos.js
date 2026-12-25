/* Forma de pago (efectivo, débito o crédito) y moneda de cada gasto o pago. Por defecto, dólares. */
import { item } from './acciones';
import { itemPrice } from './calculos';
import { conv } from './cotizaciones';
import { MONEDAS, S } from './estado';
import { fmt } from './fechas';
import { sepPrecio } from './pasajeros';
import { MON_PAIS, paisDe, situacion } from './uso';
import { itemTitle } from './vistas';

const FORMAS = [
  ['efectivo', '💵', 'Efectivo'],
  ['debito', '🏧', 'Débito'],
  ['credito', '💳', 'Crédito'],
];
const MON_PAGO = 'USD';
const formaTx = (k) => {
  const f = FORMAS.find((x) => x[0] === k);
  return f ? f[1] + ' ' + f[2] : '';
};
const formaOps = [['', 'Sin indicar'], ...FORMAS.map(([k, i, l]) => [k, i + ' ' + l])];
// Primero dólares, después la moneda del lugar y la del viaje
const monPago = (t) => {
  const p = [...new Set([MON_PAGO, MON_PAIS[paisDe(situacion(t).ciudad)], t.moneda])].filter((m) => MONEDAS[m]);
  return [...p, ...Object.keys(MONEDAS).filter((m) => !p.includes(m))].map((m) => [m, m === MON_PAGO ? 'USD (dólares)' : m]);
};
function porForma(t) {
  const r = {},
    falta = [];
  let sin = 0;
  const suma = (k, m, mon) => {
    const u = conv(m, mon, MON_PAGO);
    if (u == null) {
      sin++;
      return;
    }
    k = FORMAS.some((x) => x[0] === k) ? k : '';
    r[k] = (r[k] || 0) + u;
  };
  t.gastos.forEach((g) => suma(g.forma, g.monto, g.moneda));
  t.items
    .filter((it) => it.estado === 'pagado')
    .forEach((it) => {
      const p = itemPrice(t, it);
      if (!p) return;
      suma(it.forma, p.monto, p.moneda);
      if (!it.forma) falta.push(it);
    });
  return { r, falta, sin, total: Object.values(r).reduce((a, b) => a + b, 0) };
}
function formasHtml(t) {
  const { r, falta, sin, total } = porForma(t);
  if (!total && !sin) return '';
  const fila = (l, x, c = '') =>
    `<tr class="${c}"><td>${l}</td><td class="n"><b>${fmt(x, MON_PAGO)}</b>${t.moneda !== MON_PAGO ? `<div class="small mute">≈ ${fmt(conv(x, MON_PAGO, t.moneda), t.moneda)}</div>` : ''}</td></tr>`;
  return `<div class="card"><h3>Cómo pagaron</h3><div class="small mute" style="margin-bottom:6px">Pasajes, hospedajes y gastos ya pagados, en dólares.</div>
    <table>${FORMAS.filter((f) => r[f[0]])
      .map((f) => fila(f[1] + ' ' + f[2], r[f[0]]))
      .join('')}${r[''] ? fila('<span class="mute">Sin indicar</span>', r['']) : ''}${fila('<b>Total pagado</b>', total)}</table>
    ${falta.length ? `<div class="small mute" style="margin-top:8px">Falta indicar cómo pagaron:</div>${falta.map((it) => `<button class="fila" data-a="yaPago" data-id="${it.id}"><span class="grow">${itemTitle(it)}</span><span class="mute">›</span></button>`).join('')}` : ''}
    ${sin ? `<p class="small neg">${sin} importe(s) sin cotización: abrí el Conversor y actualizá las cotizaciones.</p>` : ''}</div>`;
}
// En cada pasaje, hospedaje o actividad ya pagados
function pagoHtml(t, it) {
  if (it.estado !== 'pagado') return '';
  return `<div class="pagado"><div class="chips"><span class="small mute">Pagado con</span>${FORMAS.map(([k, i, l]) => `<button data-a="formaIt" data-id="${it.id}" data-k="${k}" class="${it.forma === k ? 'on' : ''}" aria-pressed="${it.forma === k}">${i} ${l}</button>`).join('')}</div>
    <div class="row small">${it.cobro && !sepPrecio(t, it) ? `<span>Importe cobrado: <b>${fmt(it.cobro.monto, it.cobro.moneda)}</b></span>` : ''}<button class="ghost" data-a="${sepPrecio(t, it) ? 'codEdit' : 'yaPago'}" data-id="${it.id}">${sepPrecio(t, it) ? 'Cambiar lo que pagó cada uno' : it.cobro ? 'Cambiar importe' : it.opciones.length ? 'Cargar el importe en dólares' : 'Cargar importe'}</button></div></div>`;
}
const A_PAGOS = {
  formaIt(d) {
    const it = item(d.id);
    if (it.forma === d.k) delete it.forma;
    else {
      it.forma = d.k;
      S.ultForma = d.k;
    }
  },
  grChip(d, el) {
    el.closest('.grp')
      .querySelectorAll('button')
      .forEach((b) => b.classList.toggle('on', b === el));
    return false;
  },
};

export { A_PAGOS, FORMAS, MON_PAGO, formaOps, formaTx, formasHtml, monPago, pagoHtml };

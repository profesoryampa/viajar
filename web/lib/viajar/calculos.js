import { URBANO, misma } from './conexiones';
import { conv } from './cotizaciones';
import { hoy } from './fechas';
import { sepPrecio } from './pasajeros';

/* ============ Cálculos del viaje ============ */
const nV = (t) => Math.max(1, t.viajeros.length);
const optMonto = (t, it, o) => (o.precio || 0) * (it.porPersona ? nV(t) : 1);
const optVal = (o) => conv(o.precio || 0, o.moneda, 'USD') ?? (o.precio || 0);
const cheapest = (it) => it.opciones.slice().sort((a, b) => optVal(a) - optVal(b))[0];
function itemPrice(t, it) {
  const sp = it.sep && sepPrecio(t, it);
  if (sp) return sp;
  if (!it.opciones.length) return null;
  let o = it.opciones.find((o) => o.id === it.elegida);
  const est = !o;
  if (!o) o = cheapest(it);
  if (it.estado === 'pagado' && it.cobro)
    return { o, monto: it.cobro.monto, moneda: it.cobro.moneda, base: conv(it.cobro.monto, it.cobro.moneda, t.moneda), est }; // lo que cobraron de verdad
  const m = optMonto(t, it, o);
  return { o, monto: m, moneda: o.moneda, base: conv(m, o.moneda, t.moneda), est };
}
// ¿Se paga antes de salir o durante el viaje? Manda lo que eligió el usuario; si no, la fecha del pago; si no, los vuelos van antes
function cuando(t, it) {
  if (it.paga) return it.paga;
  if (it.estado === 'pagado' && it.pagoEl) return t.desde && it.pagoEl >= t.desde ? 'viaje' : 'antes';
  return it.tipo === 'avion' ? 'antes' : 'viaje';
}
const cuandoGasto = (t, g) => (t.desde && g.fecha && g.fecha < t.desde ? 'antes' : 'viaje');
function fijarPagos(t) {
  t.items.forEach((it) => {
    if (it.estado !== 'pagado') delete it.pagoEl;
    else if (!it.pagoEl) it.pagoEl = hoy();
  });
}
function totals(t) {
  const cats = {},
    det = {},
    antes = { pag: 0, pend: 0 },
    viaje = { pag: 0, pend: 0 },
    sinPrecio = [];
  let plan = 0,
    gast = 0,
    sin = 0;
  const suma = (k, b, c, pag) => {
    cats[k] = (cats[k] || 0) + b;
    det[k] = det[k] || { antes: 0, viaje: 0 };
    det[k][c] += b;
    (c === 'antes' ? antes : viaje)[pag ? 'pag' : 'pend'] += b;
  };
  for (const it of t.items) {
    const p = itemPrice(t, it);
    if (!p) {
      if (it.estado === 'pagado') sinPrecio.push(it);
      continue;
    }
    if (p.base == null) {
      sin++;
      continue;
    }
    plan += p.base;
    suma(
      it.clase === 'tramo' || it.eqDe ? 'Traslados' : it.clase === 'hospedaje' ? 'Hospedaje' : 'Actividades',
      p.base,
      cuando(t, it),
      it.estado === 'pagado',
    );
  }
  for (const g of t.gastos) {
    const b = conv(g.monto, g.moneda, t.moneda);
    if (b == null) {
      sin++;
      continue;
    }
    gast += b;
    suma(g.cat, b, cuandoGasto(t, g), true);
  }
  const total = plan + gast,
    ta = antes.pag + antes.pend,
    tv = viaje.pag + viaje.pend;
  // para gastar en viaje: el monto que fijó el usuario o lo que queda del total después de los pagos previos
  const presViaje = t.presViaje != null ? t.presViaje : t.presupuesto ? t.presupuesto - ta : null;
  return {
    cats,
    det,
    plan,
    gast,
    sin,
    sinPrecio,
    total,
    antes: { ...antes, total: ta },
    viaje: { ...viaje, total: tv },
    pagado: antes.pag + viaje.pag,
    presViaje,
  };
}
function cityList(t) {
  const m = new Map();
  const add = (n) => {
    n = (n || '').trim();
    if (n && !m.has(n.toLowerCase())) m.set(n.toLowerCase(), n);
  };
  sorted(t.items)
    .filter((it) => !URBANO.includes(it.tipo))
    .forEach((it) => {
      add(it.origen);
      add(it.destino);
      add(it.ciudad);
    });
  (t.ciudades || []).forEach(add);
  (t.lugares || []).forEach((x) => [...m.values()].some((n) => misma(n, x.c)) || add(x.c)); // que ningún lugar cargado quede escondido
  return [...m.values()];
}
// Por fecha; en el mismo día manda el orden del recorrido y si no, la hora
const sorted = (items) =>
  items
    .slice()
    .sort(
      (a, b) =>
        (a.fecha || '9999').localeCompare(b.fecha || '9999') ||
        (a.ord != null && b.ord != null ? a.ord - b.ord : (a.hora || '').localeCompare(b.hora || '')),
    );

export { cheapest, cityList, cuando, cuandoGasto, fijarPagos, itemPrice, nV, optMonto, sorted, totals };

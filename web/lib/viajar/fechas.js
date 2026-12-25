/* ============ Fechas y formato ============ */
const D = (s) => new Date(s + 'T12:00:00');
const iso = (d) => d.toISOString().slice(0, 10);
const hoy = () => {
  const d = new Date();
  d.setHours(12);
  return iso(d);
};
const addDays = (s, n) => {
  const d = D(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const fDate = (s, o = { day: 'numeric', month: 'short' }) => (s ? D(s).toLocaleDateString('es-AR', o) : '');
const fLong = (s) => (s ? D(s).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
const nDias = (a, b) => (a && b ? Math.round((D(b) - D(a)) / 864e5) : 0);
const fmt = (x, c) => {
  if (x == null || isNaN(x)) return '—';
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: c, maximumFractionDigits: Math.abs(x) >= 100 ? 0 : 2 }).format(x);
  } catch {
    return x.toFixed(2) + ' ' + c;
  }
};
const url = (l) => (/^https?:\/\//i.test(l) ? l : 'https://' + l);

export { D, addDays, fDate, fLong, fmt, hoy, iso, nDias, url };

import { S, save } from './estado';

/* ============ Cotizaciones ============ */
async function refreshRates() {
  const [a, b] = await Promise.allSettled([
    fetch('https://open.er-api.com/v6/latest/USD').then((r) => r.json()),
    fetch('https://dolarapi.com/v1/dolares').then((r) => r.json()),
  ]);
  let ok = false;
  if (a.status === 'fulfilled' && a.value && a.value.rates) {
    S.rates = { t: Date.now(), r: a.value.rates };
    ok = true;
  }
  if (b.status === 'fulfilled' && Array.isArray(b.value)) {
    S.dolar = { t: Date.now(), d: Object.fromEntries(b.value.map((x) => [x.casa, x.venta])) };
    ok = true;
  }
  save();
  return ok;
}
function arsRate() {
  if (S.tipoARS === 'manual') return S.manualARS || null;
  return (S.dolar && S.dolar.d[S.tipoARS]) || (S.rates && S.rates.r.ARS) || null;
}
function perUSD(c) {
  if (c === 'USD') return 1;
  if (c === 'ARS') return arsRate();
  return (S.rates && S.rates.r[c]) || null;
}
function conv(x, de, a) {
  if (x == null) return null;
  if (de === a) return x;
  const p = perUSD(de),
    q = perUSD(a);
  return p && q ? (x / p) * q : null;
}

export { conv, perUSD, refreshRates };

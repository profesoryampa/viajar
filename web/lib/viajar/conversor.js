import { conv, perUSD } from './cotizaciones';
import { $, DOLARES, MONEDAS, S } from './estado';
import { fmt } from './fechas';

/* ============ Conversor ============ */
function viewConv() {
  const c = S.conv,
    sel = (v, k) =>
      `<select data-c="${k}">${Object.entries(MONEDAS)
        .map(([m, n]) => `<option value="${m}" ${m === v ? 'selected' : ''}>${m} · ${n}</option>`)
        .join('')}</select>`;
  const dol = S.dolar
    ? Object.entries(DOLARES)
        .filter(([k]) => S.dolar.d[k])
        .map(
          ([k, n]) =>
            `<button data-a="tipo" data-id="${k}" class="${S.tipoARS === k ? 'on' : ''}">${n} <b>${fmt(S.dolar.d[k], 'ARS')}</b></button>`,
        )
        .join('')
    : '';
  const ts = S.rates ? new Date(S.rates.t).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : null;
  return `<h1>Conversor</h1><div class="mute" style="margin-bottom:12px">Pesos a otras monedas, y al revés.</div>
  <div class="card"><div class="conv"><input type="number" inputmode="decimal" data-c="cm" value="${c.m}">${sel(c.de, 'cd')}</div>
    <div class="row" style="margin:8px 0"><button data-a="swap">⇅ Invertir</button><span class="grow"></span></div>
    <div class="conv"><div id="convOut">—</div>${sel(c.a, 'ca')}</div><div id="convSub" class="small mute"></div></div>
  <div class="card"><h3>¿Qué dólar uso para los pesos?</h3>
    <div class="chips">${dol}<button data-a="tipo" data-id="manual" class="${S.tipoARS === 'manual' ? 'on' : ''}">A mano</button></div>
    ${S.tipoARS === 'manual' ? `<div class="row"><span>1 USD =</span><input type="number" data-c="manual" value="${S.manualARS || ''}" placeholder="pesos" style="width:140px"><span>ARS</span></div>` : ''}
    <div class="small mute" style="margin-top:6px">«Tarjeta» es lo que terminás pagando por consumos con tarjeta en el exterior; «Blue» o «MEP» si llevás dólares billete. Esta elección se usa en todos los presupuestos.</div>
    <div class="row" style="margin-top:10px"><button data-a="rates">Actualizar cotizaciones</button><span class="small mute" id="ratesTs">${ts ? 'Última actualización: ' + ts : 'Sin cotizaciones todavía'}</span></div></div>
  <div class="card"><h3>Tabla de bolsillo</h3><div id="convTabla"></div></div>`;
}
function updConv() {
  const c = S.conv,
    r = conv(+c.m || 0, c.de, c.a),
    out = $('#convOut');
  if (!out) return;
  out.textContent = r == null ? 'Sin cotización' : fmt(r, c.a);
  const u = conv(1, c.a, c.de);
  $('#convSub').textContent = u == null ? 'Tocá «Actualizar cotizaciones» (necesita internet).' : `1 ${c.a} = ${fmt(u, c.de)}`;
  const ext = c.a !== 'ARS' ? c.a : c.de,
    loc = ext === c.a ? c.de : c.a,
    p = perUSD(ext);
  if (!p || ext === loc || conv(1, ext, loc) == null) {
    $('#convTabla').innerHTML = '<span class="mute small">Elegí dos monedas distintas con cotización.</span>';
    return;
  }
  const f = Math.pow(10, Math.max(0, Math.round(Math.log10(p))));
  $('#convTabla').innerHTML =
    `<table><tr><th>${ext}</th><th class="n">${loc}</th></tr>${[1, 2, 5, 10, 20, 50, 100, 200, 500].map((x) => `<tr><td>${fmt(x * f, ext)}</td><td class="n">${fmt(conv(x * f, ext, loc), loc)}</td></tr>`).join('')}</table>`;
}

export { updConv, viewConv };

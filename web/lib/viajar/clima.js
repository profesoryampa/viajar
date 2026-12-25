import { S, enc, save } from './estado';
import { D, iso } from './fechas';
import { comoFigura, mejorCiudad, quedaEn } from './ubicar';

/* ============ Clima (Open-Meteo, sin clave) ============ */
const WX = (c) =>
  c === 0
    ? ['☀️', 'Despejado']
    : c <= 2
      ? ['🌤️', 'Algo nublado']
      : c === 3
        ? ['☁️', 'Nublado']
        : c <= 48
          ? ['🌫️', 'Niebla']
          : c <= 57
            ? ['🌦️', 'Llovizna']
            : c <= 67
              ? ['🌧️', 'Lluvia']
              : c <= 77
                ? ['🌨️', 'Nieve']
                : c <= 82
                  ? ['🌦️', 'Chaparrones']
                  : c <= 86
                    ? ['🌨️', 'Nevadas']
                    : ['⛈️', 'Tormenta'];
async function geocode(name) {
  const key = name.toLowerCase();
  if (S.geo[key]) return S.geo[key];
  const [ciudad, pais] = name.split(',').map((s) => s.trim());
  const buscar = async (tx) =>
    (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${enc(tx)}&count=20&language=es`).then((r) => r.json())).results ||
    [];
  // Si aclararon el lugar («Colonia, Alemania»), vale eso antes que el nombre de siempre
  const f = comoFigura(ciudad),
    rs = f ? await buscar(f[0]) : [],
    r = (f && (!pais || quedaEn(rs[0], pais)) && rs[0]) || mejorCiudad(await buscar(ciudad), ciudad, pais);
  if (!r) return null;
  S.geo[key] = { lat: r.latitude, lon: r.longitude, nombre: r.name, pais: r.country || '', reg: r.admin1 || '', tz: r.timezone || '' };
  save();
  return S.geo[key];
}
const wxCache = {};
async function weather(g) {
  const k = g.lat + ',' + g.lon;
  if (wxCache[k] && Date.now() - wxCache[k].t < 18e5) return wxCache[k].d;
  const d = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=14`,
  ).then((r) => r.json());
  wxCache[k] = { t: Date.now(), d };
  return d;
}
async function climaHistorico(g, t) {
  // mismas fechas del año anterior ya transcurrido, como referencia de clima típico
  let a = D(t.desde),
    b = D(t.hasta || t.desde);
  const lim = new Date(Date.now() - 6 * 864e5);
  while (b > lim) {
    a.setFullYear(a.getFullYear() - 1);
    b.setFullYear(b.getFullYear() - 1);
  }
  if ((b - a) / 864e5 > 30) b = new Date(a.getTime() + 30 * 864e5);
  const d = await fetch(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${g.lat}&longitude=${g.lon}&start_date=${iso(a)}&end_date=${iso(b)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`,
  ).then((r) => r.json());
  const mx = d.daily.temperature_2m_max.filter((x) => x != null),
    mn = d.daily.temperature_2m_min.filter((x) => x != null);
  if (!mx.length) return null;
  const avg = (v) => Math.round(v.reduce((s, x) => s + x, 0) / v.length);
  return {
    anio: a.getFullYear(),
    max: avg(mx),
    min: avg(mn),
    lluvia: d.daily.precipitation_sum.filter((x) => x >= 1).length,
    dias: mx.length,
  };
}

export { WX, climaHistorico, geocode, weather };

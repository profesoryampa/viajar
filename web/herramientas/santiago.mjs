// Resume los recorridos oficiales de Santiago (GTFS de la DTPM) en un archivo que entra en el celular.
//   1. Bajar el GTFS vigente de https://www.dtpm.cl/index.php/noticias/gtfs-vigente y descomprimirlo en una carpeta
//   2. node herramientas/santiago.mjs carpeta
//   3. Poner el nombre del archivo nuevo en ARCHIVO, en lib/viajar/micros.js, y borrar el anterior
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const D = process.argv[2];
if (!D) throw new Error('Falta la carpeta con los archivos del GTFS');
const partir = (s) => {
  const o = [];
  let c = '',
    q = false;
  for (const x of s)
    if (x === '"') q = !q;
    else if (x === ',' && !q) {
      o.push(c);
      c = '';
    } else c += x;
  return [...o, c];
};
const leer = (f) => {
  const [k, ...l] = readFileSync(`${D}/${f}.txt`, 'utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map(partir);
  return l.map((v) => Object.fromEntries(k.map((x, i) => [x, v[i]])));
};
const seg = (x) => {
  const [h, m, s] = x.split(':');
  return h * 3600 + m * 60 + +s;
};
const mediana = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const de = (m, k, f) => m.get(k) ?? m.set(k, f()).get(k);
const num = (x) => Math.round(x * 1e5);

const [info] = leer('feed_info'),
  rutas = leer('routes'),
  viajes = leer('trips'),
  paradas = new Map(leer('stops').map((s) => [s.stop_id, s]));
const frec = new Map();
for (const f of leer('frequencies')) de(frec, f.trip_id, () => []).push(f);
const horarios = new Map();
for await (const l of createInterface({ input: createReadStream(`${D}/stop_times.txt`) })) {
  const [t, a, , s, n] = l.split(',');
  if (t !== 'trip_id') de(horarios, t, () => []).push([s, seg(a), +n]);
}

// Estaciones, con sus accesos a la calle
const est = [],
  nEst = new Map();
for (const s of paradas.values())
  if (s.location_type === '1') {
    nEst.set(s.stop_id, est.length);
    est.push([s.stop_name, num(s.stop_lat), num(s.stop_lon), []]);
  }
for (const s of paradas.values())
  if (s.location_type === '2' && nEst.has(s.parent_station))
    est[nEst.get(s.parent_station)][3].push([s.stop_name, num(s.stop_lat), num(s.stop_lon)]);

const lin = rutas.map((r) => [r.route_short_name, r.route_long_name, +r.route_type, r.route_color, r.route_text_color]),
  nLin = new Map(rutas.map((r, i) => [r.route_id, i]));
// Nodos: cada parada de bus, y cada estación una vez por línea (los dos andenes son el mismo nodo)
const nod = [],
  nNod = new Map();
const nodo = (id, l) => {
  const s = paradas.get(id),
    e = lin[l][2] !== 3 ? nEst.get(s.parent_station) : undefined;
  return de(nNod, e === undefined ? id : `${e}|${l}`, () => {
    const m = /^([A-Z]+\d+) ?- ?(.*)$/.exec(s.stop_name);
    nod.push(e === undefined ? [m ? m[2] : s.stop_name, num(s.stop_lat), num(s.stop_lon), m ? m[1] : ''] : [e, l]);
    return nod.length - 1;
  });
};

// Recorridos: los viajes de una línea que paran en los mismos lugares
const rec = new Map();
for (const t of viajes) {
  const h = (horarios.get(t.trip_id) || []).sort((a, b) => a[2] - b[2]);
  if (h.length < 2) continue;
  const l = nLin.get(t.route_id),
    ns = h.map((x) => nodo(x[0], l)),
    r = de(rec, [l, t.direction_id, t.trip_headsign, ns].join('|'), () => ({ l, d: +t.direction_id, c: t.trip_headsign, ns, viajes: [] }));
  r.viajes.push({ s: t.service_id, h: h.map((x) => x[1]), f: frec.get(t.trip_id) });
}
const servicios = leer('calendar').map((c) => c.service_id);
const pat = [];
for (const r of rec.values()) {
  const dur = (v) => v.h.at(-1) - v.h[0],
    tipo = [...r.viajes].sort((a, b) => dur(a) - dur(b))[r.viajes.length >> 1],
    bandas = {};
  for (const s of new Set(r.viajes.map((v) => v.s))) {
    const vs = r.viajes.filter((v) => v.s === s),
      con = vs.filter((v) => v.f).flatMap((v) => v.f.map((f) => [seg(f.start_time) / 60, seg(f.end_time) / 60, +f.headway_secs, dur(v)])),
      sin = vs.filter((v) => !v.f);
    // El metro trae cada tren por separado: se resumen por hora. Los trenes sueltos, que salen de mitad de línea, no cuentan
    if (sin.length >= 8 || (sin.length && lin[r.l][2] === 0)) {
      const sal = sin.map((v) => v.h[0] / 60),
        ini = Math.min(...sal),
        fin = Math.max(...sal);
      for (let h = Math.floor(ini / 60); h <= Math.floor(fin / 60); h++) {
        const x = sin.filter((v) => Math.floor(v.h[0] / 3600) === h);
        if (x.length)
          con.push([
            Math.max(ini, h * 60),
            Math.min(fin + 1, h * 60 + 60),
            Math.round((Math.min(fin + 1, h * 60 + 60) - Math.max(ini, h * 60)) * 60) / x.length,
            mediana(x.map(dur)),
          ]);
      }
    }
    if (con.length) bandas[s] = con.map((b) => b.map(Math.round)).sort((a, b) => a[0] - b[0]);
  }
  if (Object.keys(bandas).length) pat.push([r.l, r.d, r.c, r.ns, tipo.h.map((x) => x - tipo.h[0]), bandas]);
}

const fecha = (x) => `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}`,
  DIAS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const salida = {
  version: info.feed_version,
  desde: fecha(info.feed_start_date),
  hasta: fecha(info.feed_end_date),
  dias: Object.fromEntries(leer('calendar').map((c) => [c.service_id, DIAS.map((d) => +c[d]).join('')])),
  excepciones: leer('calendar_dates').map((x) => [fecha(x.date), x.service_id, +(x.exception_type === '1')]),
  lin,
  est,
  nod,
  pat,
};
const nombre = `santiago-${info.feed_start_date}.json`;
writeFileSync(new URL(`../public/datos/${nombre}`, import.meta.url), JSON.stringify(salida));
console.log(nombre, `${lin.length} líneas, ${est.length} estaciones, ${nod.length} paradas, ${pat.length} recorridos`, servicios.join(' '));

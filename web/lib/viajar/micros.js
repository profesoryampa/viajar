/* Metro + buses en Santiago con los recorridos oficiales (GTFS de la DTPM): qué tomar, dónde subir y dónde bajar.
   No depende de la pantalla ni de la conexión: lo usan la ficha de la ciudad y la ruta /api/asistente.
   El archivo de datos lo prepara herramientas/santiago.mjs. */
const ARCHIVO = '/datos/santiago-20261226.json';
const FUENTE = 'https://www.dtpm.cl/index.php/noticias/gtfs-vigente';

// Lugares que se buscan seguido, con su ubicación en OpenStreetMap
const LUGARES = [
  ['Arauco Premium Outlet Buenaventura', -33.3321, -70.70396],
  ['Easton Outlet Mall', -33.33487, -70.71251],
  ['Costanera Center', -33.41799, -70.60642],
];
// En el aeropuerto, donde para el bus gratuito que acerca al 555
const AEROPUERTO = { txt: 'Aeropuerto Arturo Merino Benítez', lat: -33.3972, lon: -70.7936 };
// Un barrio no es un punto: se toma su estación de metro más céntrica
const BARRIOS = {
  providencia: 'Pedro de Valdivia',
  'las condes': 'Escuela Militar',
  bellavista: 'Baquedano',
  lastarria: 'Universidad Católica',
  'barrio lastarria': 'Universidad Católica',
  'barrio bellavista': 'Baquedano',
  'barrio italia': 'Santa Isabel',
  quilicura: 'Plaza Quilicura',
};

const A_PIE = 1100, // metros que se aceptan para llegar a la primera parada, o desde la última
  COMBINAR = 380, // y para cambiar de una parada a otra
  MAX = 4; // vehículos por viaje
const metros = (a, b) => {
  const r = Math.PI / 180;
  return 6371e3 * Math.hypot((b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), (b.lat - a.lat) * r);
};
const CALLES = 1.3; // las cuadras alargan la línea recta
const aPie = (m) => m / 75; // minutos
const llano = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/* ---- Abrir los datos ---- */
function abrir(d) {
  const est = d.est.map(([n, la, lo, ac]) => ({
    n,
    lat: la / 1e5,
    lon: lo / 1e5,
    ac: (ac.some((x) => !/^Ascensor/.test(x[0])) ? ac.filter((x) => !/^Ascensor/.test(x[0])) : ac).map(([n, la, lo]) => ({
      n: n.replace(/ \([A-Z]\d?\)$/, ''),
      letra: (/\(([A-Z]\d?)\)$/.exec(n) || [])[1] || '',
      lat: la / 1e5,
      lon: lo / 1e5,
    })),
  }));
  const nod = d.nod.map((x, i) =>
    x.length === 2
      ? { i, est: x[0], lin: x[1], n: est[x[0]].n, lat: est[x[0]].lat, lon: est[x[0]].lon }
      : { i, est: -1, n: x[0], lat: x[1] / 1e5, lon: x[2] / 1e5, cod: x[3] },
  );
  const R = { ...d, est, nod, pasan: nod.map(() => []), celdas: new Map(), vecinos: new Map() };
  d.pat.forEach((p, k) => p[3].forEach((n, i) => R.pasan[n].push([k, i])));
  nod.forEach((n) => {
    const k = celda(n.lat, n.lon);
    if (!R.celdas.has(k)) R.celdas.set(k, []);
    R.celdas.get(k).push(n);
  });
  return R;
}
const PASO = 0.005;
const celda = (la, lo) => Math.floor(la / PASO) * 1e6 + Math.floor(lo / PASO);
function alrededor(R, p, m) {
  const r = Math.ceil(m / 111e3 / PASO / 0.83),
    o = [];
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) o.push(...(R.celdas.get(celda(p.lat + a * PASO, p.lon + b * PASO)) || []));
  return o;
}
// La puerta de la estación que queda más cerca de un punto
const puerta = (R, n, p) => {
  const ac = n.est < 0 ? [] : R.est[n.est].ac;
  return ac.length ? ac.reduce((a, b) => (metros(a, p) <= metros(b, p) ? a : b)) : n;
};
const esMetro = (R, n) => n.est >= 0;
const DENTRO = 2.5; // de la calle al andén, o al revés

// Paradas a las que se puede llegar caminando desde un punto, de la más cercana a la más lejana
function cercanas(R, p, max = A_PIE) {
  const l = alrededor(R, p, max)
    .map((n) => {
      const q = puerta(R, n, p);
      return { n: n.i, lat: q.lat, lon: q.lon, m: metros(p, q) * CALLES };
    })
    .filter((x) => x.m <= max)
    .sort((a, b) => a.m - b.m);
  return l.filter((x, i) => i < 70 || esMetro(R, R.nod[x.n]));
}
function cambios(R, i) {
  if (R.vecinos.has(i)) return R.vecinos.get(i);
  const a = R.nod[i],
    o = [];
  for (const b of alrededor(R, a, COMBINAR + 250)) {
    if (b.i === i) continue;
    if (a.est >= 0 && a.est === b.est) {
      o.push([b.i, 0, 4]);
      continue;
    }
    const pa = puerta(R, a, b),
      pb = puerta(R, b, pa),
      m = metros(pa, pb) * CALLES;
    if (m <= COMBINAR) o.push([b.i, m, aPie(m) + (esMetro(R, a) ? DENTRO : 0) + (esMetro(R, b) ? DENTRO : 0)]);
  }
  R.vecinos.set(i, o);
  return o;
}

/* ---- Horarios ---- */
const HORA = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)$/;
const diaDe = (f) => new Date(f + 'T12:00:00Z').getUTCDay();
const otroDia = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function servicios(R, f) {
  const s = new Set(Object.keys(R.dias).filter((k) => R.dias[k][diaDe(f)] === '1'));
  R.excepciones.forEach(([d, k, va]) => d === f && (va ? s.add(k) : s.delete(k)));
  return s;
}
// Las franjas de un recorrido ese día, y las de la noche anterior que siguen después de las 0
function franjas(R, C, k) {
  if (C.fr.has(k)) return C.fr.get(k);
  const b = R.pat[k][5],
    o = [];
  for (const s in b) {
    if (C.hoy.has(s)) o.push(...b[s]);
    if (C.ayer.has(s)) o.push(...b[s].filter((x) => x[1] > 1440).map(([i, f, h, d]) => [i - 1440, f - 1440, h, d]));
  }
  o.sort((x, y) => x[0] - y[0]);
  C.fr.set(k, o);
  return o;
}
const corre = (R, k, i, dur) => {
  const t = R.pat[k][4];
  return (t[i] / (t[t.length - 1] || 1)) * (dur / 60);
};
// Cuánto se espera en una parada a partir de una hora, y con qué duración circula
function espera(R, C, k, i, t) {
  let r = null;
  for (const [ini, fin, h, dur] of franjas(R, C, k)) {
    const sale = t - corre(R, k, i, dur);
    if (sale >= fin) continue;
    const e = h / 120 + (sale < ini ? ini - sale : 0);
    if (e <= C.tope && (!r || e < r.e)) r = { e, dur, h: h / 60 };
    if (sale < ini) break;
  }
  return r;
}
function contexto(R, cuando, tope = 90) {
  const m = HORA.exec(cuando);
  if (!m) throw new Error('hora');
  return { f: m[1], t0: +m[2] * 60 + +m[3], hoy: servicios(R, m[1]), ayer: servicios(R, otroDia(m[1], -1)), fr: new Map(), tope };
}

/* ---- Buscar el camino ----
   En cada vuelta se agrega un vehículo. Se busca el menor costo: el tiempo, con un recargo por caminar y por combinar. */
const PESO = { pie: 1.6, espera: 1.2, combinar: 5 };
function camino(R, C, desde, hasta, sin) {
  const N = R.nod.length,
    mejor = new Float64Array(N).fill(1e9),
    fin = new Map(hasta.map((x) => [x.n, x]));
  let ant = new Array(N),
    marcas = new Set(),
    meta = null;
  for (const x of desde) {
    const min = aPie(x.m) + (esMetro(R, R.nod[x.n]) ? DENTRO : 0);
    ant[x.n] = { c: aPie(x.m) * PESO.pie + (min - aPie(x.m)), t: C.t0 + min, n: x.n, m: x.m };
    mejor[x.n] = ant[x.n].c;
    marcas.add(x.n);
  }
  for (let v = 0; v < MAX && marcas.size; v++) {
    const por = new Map(),
      sig = new Array(N),
      llega = new Set();
    for (const n of marcas) for (const [k, i] of R.pasan[n]) if (!(por.get(k) <= i) && !sin.has(R.pat[k][0])) por.set(k, i);
    for (const [k, i0] of por) {
      const ns = R.pat[k][3];
      let u = null;
      for (let j = i0; j < ns.length; j++) {
        const n = ns[j];
        let c = 1e9;
        if (u) {
          const min = corre(R, k, j, u.dur) - corre(R, k, u.i, u.dur);
          c = u.c + min;
          if (c < mejor[n] - 0.01 && (!meta || c < meta.c)) {
            mejor[n] = c;
            sig[n] = { c, t: u.t + min, n, k, i: u.i, j, e: u.e, h: u.h, min, sube: u.t, de: u.de };
            llega.add(n);
          }
        }
        const a = ant[n];
        if (a && a.c < c && marcas.has(n)) {
          const w = espera(R, C, k, j, a.t);
          if (w) {
            const cc = a.c + w.e * PESO.espera + (v ? PESO.combinar : 0);
            if (cc < c) u = { i: j, c: cc, t: a.t + w.e, e: w.e, h: w.h, dur: w.dur, de: a };
          }
        }
      }
    }
    for (const n of llega) {
      const x = fin.get(n),
        a = sig[n];
      if (!x) continue;
      const min = aPie(x.m) + (esMetro(R, R.nod[n]) ? DENTRO : 0),
        c = a.c + aPie(x.m) * PESO.pie + (min - aPie(x.m));
      if (!meta || c < meta.c) meta = { c, t: a.t + min, de: a, m: x.m };
    }
    // de cada parada a la que se llegó, caminando a las que están cerca
    marcas = new Set(llega);
    for (const n of llega)
      for (const [b, m, min] of cambios(R, n)) {
        const c = sig[n].c + aPie(m) * PESO.pie + (min - aPie(m));
        if (c < mejor[b] - 0.01 && (!meta || c < meta.c)) {
          mejor[b] = c;
          sig[b] = { c, t: sig[n].t + min, n: b, m, min, de: sig[n] };
          marcas.add(b);
        }
      }
    ant = sig;
  }
  return meta;
}
// Lo mínimo para volver a armar el viaje: hora, metros a pie, destino y, por cada vehículo, recorrido y paradas
function resumir(cuando, meta, b) {
  const l = [];
  let x = meta.de,
    m = meta.m;
  const pie = [Math.round(m)];
  while (x) {
    if (x.k !== undefined) {
      l.unshift([x.k, x.i, x.j]);
      pie.unshift(0);
    } else pie[0] = Math.round(x.m);
    x = x.de;
  }
  return { cuando, l, pie, b: [b.lat, b.lon] };
}
/** Hasta dos formas de ir. `a` y `b` pueden traer en `cerca` las distancias reales a pie (ver `cercanas`). */
function calcular(R, a, b, cuando) {
  const C = contexto(R, cuando, 45),
    d = a.cerca || cercanas(R, a),
    h = b.cerca || cercanas(R, b);
  if (!d.length || !h.length) return { no: d.length ? 'hasta' : 'desde', viajes: [] };
  let m1 = camino(R, C, d, h, new Set());
  if (!m1) {
    // hay recorridos que pasan cada dos horas: se ofrecen solo si no queda otra
    C.tope = 90;
    m1 = camino(R, C, d, h, new Set());
  }
  const andando = aPie(metros(a, b) * CALLES);
  if (andando <= 12 || (m1 && andando <= m1.t - C.t0)) return { pie: Math.round(andando), viajes: [] };
  if (!m1) return { no: 'hora', viajes: [] };
  const s1 = resumir(cuando, m1, b),
    buses = s1.l.map(([k]) => R.pat[k][0]).filter((l) => R.lin[l][2] === 3),
    m2 = buses.length ? camino(R, C, d, h, new Set(buses)) : null;
  return { viajes: [s1, ...(m2 && m2.t - m1.t <= 25 ? [resumir(cuando, m2, b)] : [])] };
}

/* ---- Contarlo ---- */
const enHora = (m) => {
  const x = Math.round(((m % 1440) + 1440) % 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
// Metro: punta, valle y bajo. Con el mismo medio de pago se combinan hasta 3 etapas en 2 horas y se paga la más cara
const BUS = 795;
function precioMetro(f, m, feriado) {
  const x = m / 60,
    d = diaDe(f);
  if (d % 6 === 0 || feriado) return 815;
  return (x >= 7 && x < 9) || (x >= 18 && x < 20) ? 895 : x < 7 || x >= 20.75 ? 735 : 815;
}
// «(M)» es el símbolo del metro en los carteles y en los nombres de las paradas
const cartel = (s) =>
  s
    .replace(/©/g, '')
    .replace(/\(?\bM\)/g, 'Metro')
    .replace(/\s+/g, ' ')
    .trim();
/** Vuelve a armar un viaje resumido, con todos los nombres. Falla si el resumen no corresponde a los datos. */
function armar(R, s) {
  const C = contexto(R, s.cuando),
    mal = () => {
      throw new Error('viaje');
    };
  const entero = (x, max) => (Number.isInteger(x) && x >= 0 && x < max ? x : mal());
  if (!Array.isArray(s.l) || !s.l.length || s.l.length > MAX || !Array.isArray(s.pie) || s.pie.length !== s.l.length + 1) mal();
  let t = C.t0;
  const pasos = [],
    nodo = (v, k) => R.nod[R.pat[v[0]][3][v[k]]];
  s.l.forEach((v) => {
    if (!Array.isArray(v)) mal();
    const p = R.pat[entero(v[0], R.pat.length)];
    entero(v[1], p[3].length);
    if (entero(v[2], p[3].length) <= v[1]) mal();
  });
  s.pie.forEach((m) => entero(m, 5000));
  if (!Array.isArray(s.b) || s.b.length !== 2 || !s.b.every(Number.isFinite)) mal();
  s.l.forEach((v, q) => {
    const [k, i, j] = v,
      [l, dir, , ns] = R.pat[k],
      [linea, largo, tipo, color, texto] = R.lin[l],
      a = nodo(v, 1),
      b = nodo(v, 2),
      antes = q ? nodo(s.l[q - 1], 2) : null,
      despues = s.l[q + 1] ? nodo(s.l[q + 1], 1) : null;
    // caminar hasta acá
    const mismaEst = antes && antes.est >= 0 && antes.est === a.est;
    const camina = mismaEst
      ? 4
      : antes && antes.i === a.i
        ? 0
        : aPie(s.pie[q]) + (antes && antes.est >= 0 ? DENTRO : 0) + (a.est >= 0 ? DENTRO : 0);
    t += camina;
    const w = espera(R, C, k, i, t);
    if (!w) mal();
    // los que hacen lo mismo entre esas dos paradas: ramales de la línea y otras líneas
    const igual = [];
    for (const [k2, i2] of R.pasan[a.i]) {
      const j2 = R.pat[k2][3].indexOf(b.i, i2 + 1);
      if (j2 > 0 && (k2 === k || (espera(R, C, k2, i2, t) || { e: 99 }).e <= 20)) igual.push([k2, i2, j2]);
    }
    const mismos = igual.filter(([k2]) => R.pat[k2][0] === l && R.pat[k2][1] === dir),
      largoDe = (k2) => R.pat[k2][3].length,
      guia = tipo === 3 ? k : mismos.reduce((x, [k2]) => (largoDe(k2) > largoDe(x) ? k2 : x), k),
      dire = cartel(R.pat[guia][2]);
    const min = corre(R, k, j, w.dur) - corre(R, k, i, w.dur);
    // último de la noche que pasa por la parada
    const deLinea = R.pasan[a.i].filter(([k2, i2]) => R.pat[k2][0] === l && R.pat[k2][1] === dir && R.pat[k2][3].indexOf(b.i, i2 + 1) > 0);
    const ult = Math.max(...deLinea.flatMap(([k2, i2]) => franjas(R, C, k2).map((f) => f[1] + corre(R, k2, i2, f[3]))));
    const cada = 1 / mismos.reduce((x, [k2, i2]) => x + 1 / espera(R, C, k2, i2, t).h, 0);
    const paso = {
      medio: tipo === 1 ? 'metro' : tipo === 0 ? 'tren' : 'bus',
      linea,
      largo,
      color: '#' + color,
      texto: '#' + texto,
      pieMin: camina,
      pieM: mismaEst || (antes && antes.i === a.i) ? 0 : s.pie[q],
      mismaEst: !!mismaEst,
      sube: { n: cartel(a.n), cod: a.cod || '', lat: a.lat, lon: a.lon },
      direccion: dire,
      tambien: tipo === 3 ? [] : [...new Set(mismos.map(([k2]) => cartel(R.pat[k2][2])))].filter((x) => x !== dire),
      otras: [...new Set(igual.map(([k2]) => R.pat[k2][0]).filter((x) => x !== l))].map((x) => R.lin[x][0]),
      paradas: j - i,
      // en hora punta algunos metros saltean estaciones: la cuenta depende del tren que venga
      varia: mismos.some(([, i2, j2]) => j2 - i2 !== j - i),
      espera: w.e,
      cada,
      min,
      pasa: enHora(t + w.e),
      baja: { n: cartel(b.n), cod: b.cod || '', lat: b.lat, lon: b.lon },
      anterior: j - i > 1 ? cartel(R.nod[ns[j - 1]].n) : '',
      siguiente: j + 1 < ns.length ? cartel(R.nod[ns[j + 1]].n) : '',
      ultimo: ult,
      trazo: ns.slice(i, j + 1).map((n) => [R.nod[n].lat, R.nod[n].lon]),
      desde: t,
    };
    // por qué salida conviene ir a la calle
    if (b.est >= 0 && !(despues && despues.est === b.est)) {
      const x = puerta(R, b, despues || { lat: s.b[0], lon: s.b[1] });
      paso.salida = x === b ? '' : x.n + (x.letra ? ` (salida ${x.letra})` : '');
    }
    pasos.push(paso);
    t += w.e + min;
  });
  const z = nodo(s.l[s.l.length - 1], 2),
    finMin = aPie(s.pie[s.pie.length - 1]) + (z.est >= 0 ? DENTRO : 0);
  t += finMin;
  // Precio: cada 3 etapas o 2 horas se vuelve a pagar. Cambiar de línea dentro del metro no es otra etapa
  let costo = 0,
    etapas = 0,
    desde = 0,
    pagado = 0;
  const feriado = diaDe(C.f) !== 0 && C.hoy.has('D');
  pasos.forEach((p, i) => {
    if (i && p.mismaEst && p.medio === 'metro' && pasos[i - 1].medio === 'metro') return;
    if (p.linea === 'BA') return; // el bus de acercamiento al aeropuerto es gratuito
    const vale = p.medio === 'bus' ? BUS : precioMetro(C.f, p.desde, feriado);
    if (!etapas || etapas === 3 || p.desde - desde > 120) {
      etapas = 1;
      desde = p.desde;
      pagado = vale;
      costo += vale;
    } else {
      etapas++;
      if (vale > pagado) {
        costo += vale - pagado;
        pagado = vale;
      }
    }
  });
  // Lo más tarde que se puede salir sin perder el último de ningún tramo, con un cuarto de hora de margen
  const limite = Math.min(...pasos.map((p) => p.ultimo - (p.desde - C.t0))) - 15;
  return {
    cuando: s.cuando,
    pasos,
    min: Math.round(t - C.t0),
    sale: enHora(C.t0),
    llega: enHora(t),
    pieFin: finMin,
    pieFinM: s.pie[s.pie.length - 1],
    pieTotal: s.pie.reduce((x, y) => x + y, 0),
    costo,
    limite: enHora(Math.floor(limite / 5) * 5),
    justo: limite < C.t0,
    combina: pasos.some((p) => p.medio === 'bus') && pasos.length > 1,
  };
}
const comoPagar = (v) =>
  v.combina
    ? 'Todo con la misma tarjeta Bip!, una para cada persona, o con el código QR de la app Red: hasta dos combinaciones dentro de las 2 horas entran en un solo pasaje. En los buses no se acepta efectivo ni tarjeta bancaria.'
    : v.pasos.some((p) => p.medio === 'bus')
      ? 'Con tarjeta Bip! o con el código QR de la app Red. En los buses no se acepta efectivo ni tarjeta bancaria.'
      : 'Con tarjeta bancaria sin contacto, directo en el molinete, o con tarjeta Bip!.';
const vigente = (R, cuando) => cuando.slice(0, 10) >= R.desde && cuando.slice(0, 10) <= R.hasta;

// Lo que se escribe: un lugar de la lista, un barrio, una estación de metro o el código de una parada
function punto(R, tx) {
  const b = llano(tx).replace(/^(el|la|metro|estacion|barrio de) /, ''),
    l = LUGARES.find((x) => llano(x[0]) === b);
  if (l) return { txt: l[0], lat: l[1], lon: l[2] };
  if (/^aeropuerto\b/.test(b)) return AEROPUERTO;
  const ba = BARRIOS[b],
    e = R.est.find((x) => llano(x.n) === llano(ba || b));
  if (e) return { txt: ba ? `${tx} (metro ${e.n})` : `Metro ${e.n}`, lat: e.lat, lon: e.lon };
  const p = /^p[a-j]\d+$/.test(b) && R.nod.find((x) => x.cod && llano(x.cod) === b);
  return p ? { txt: `${p.cod}, ${p.n}`, lat: p.lat, lon: p.lon } : null;
}

export { ARCHIVO, BARRIOS, FUENTE, LUGARES, abrir, armar, calcular, cercanas, comoPagar, metros, punto, vigente };

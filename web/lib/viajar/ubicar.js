/* Elegir bien entre lo que devuelven los buscadores de ubicaciones: qué ciudad y qué terminal.
   Sin pedidos ni estado propio, para poder probarlo solo. */
const llano = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/* ---- Ciudades ---- */
// Cómo se las llama acá → cómo figuran en el buscador. Sin esto, «Tucumán» termina en un caserío de Perú.
const COMO_FIGURA = {
  tucuman: ['San Miguel de Tucumán', 'Argentina'],
  'carlos paz': ['Villa Carlos Paz', 'Argentina'],
  iguazu: ['Puerto Iguazú', 'Argentina'],
  oran: ['San Ramón de la Nueva Orán', 'Argentina'],
  colonia: ['Colonia del Sacramento', 'Uruguay'],
  'santa cruz': ['Santa Cruz de la Sierra', 'Bolivia'],
  'capital federal': ['Buenos Aires', 'Argentina'],
  caba: ['Buenos Aires', 'Argentina'],
};
const comoFigura = (ciudad) => COMO_FIGURA[llano(ciudad)] || null;
const CERCANOS = ['AR', 'CL', 'PE', 'BO', 'UY', 'PY'];
// Puerto Rico viene sin nombre de país: se completa con el código
const PAISES = new Intl.DisplayNames(['es'], { type: 'region' });
const quedaEn = (r, pais) =>
  !!r && [r.country || (r.country_code && PAISES.of(r.country_code)), r.admin1].some((x) => llano(x).includes(llano(pais)));
const nombreDe = (r) => llano(r.name).replace(/^ciudad de /, '');

// El buscador ordena por fama mundial. Si el primero queda lejos y hay una ciudad con ese mismo nombre
// en los países cercanos, se elige la cercana, salvo que sea un pueblo comparada con la otra.
function mejorCiudad(rs, ciudad, pais) {
  if (!rs.length) return null;
  if (pais) {
    const en = rs.filter((r) => quedaEn(r, pais));
    if (en.length) return en.find((r) => nombreDe(r) === llano(ciudad)) || en[0];
  }
  const primera = rs[0];
  if (CERCANOS.includes(primera.country_code)) return primera;
  const hab = (r) => r.population || 0,
    c = rs.filter((r) => CERCANOS.includes(r.country_code) && nombreDe(r) === llano(ciudad)).sort((a, b) => hab(b) - hab(a))[0];
  if (!c) return primera;
  const otroNombre = !(nombreDe(primera) + ' ').startsWith(llano(ciudad) + ' '); // «Ilorin» no es «Ilo»; «Cartagena de Indias» sí es «Cartagena»
  return otroNombre || hab(c) >= 1e5 || (hab(c) >= 1e4 && hab(primera) < hab(c) * 10) ? c : primera;
}

/* ---- Terminales, aeropuertos, estaciones y puertos ---- */
// q: categoría que se busca en el mapa · lado: grados alrededor del centro · km: hasta dónde se acepta
const ESTACION = {
  avion: { q: '[airport]', lado: 0.5, km: 60 },
  bus: { q: '[bus station]', lado: 0.15, km: 15 },
  tren: { q: '[railway station]', lado: 0.15, km: 15 },
  barco: { q: '[ferry terminal]', lado: 0.25, km: 25 },
};
ESTACION.combi = ESTACION.bus;
function kmEntre(a, b) {
  const r = Math.PI / 180,
    x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r),
    y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371;
}
// Cuánto se parece a lo que se busca; 0 = no sirve. Es preferible no mostrar nada antes que otra terminal.
function puntos(tipo, nombre, ciudad) {
  const n = llano(nombre),
    deAca = n.includes(llano(ciudad)) ? 2 : 0;
  if (tipo === 'avion')
    return !/aeropuerto|aeroparque|airport/.test(n) ? 0 : /internacional|aeroparque|international/.test(n) ? 3 + deAca : 1 + deAca;
  if (tipo === 'tren') return deAca;
  if (tipo === 'barco') return 1 + deAca;
  if (/linea|combis|colectivos|urban|metropolitan|empresa|\bto\b/.test(n)) return 0;
  return /rodoviari|terrapuerto|(terminal|estacion).*(omnibus|buses|terrestre)/.test(n) ? 3 + deAca : 0;
}
function mejorEstacion(lugares, tipo, ciudad, centro) {
  const e = ESTACION[tipo];
  if (!e) return null;
  const l = lugares
    .filter((x) => x.name)
    .map((x) => ({ txt: x.name, lat: +x.lat, lon: +x.lon }))
    .map((x) => ({ x, km: kmEntre(centro, x), p: puntos(tipo, x.txt, ciudad) }))
    .filter((y) => y.p && y.km <= e.km)
    .sort((a, b) => b.p - a.p || a.km - b.km)[0];
  return l ? l.x : null;
}

/* ---- Lugares para visitar ---- */
// La dirección como se la da a un taxista: calle y número, barrio o comuna si se llama distinto, y ciudad
const direccionDe = ({ calle, numero, comuna, ciudad, provincia }) =>
  [[calle, calle && numero].filter(Boolean).join(' '), comuna, ciudad, provincia]
    .filter(Boolean)
    .map((x) => x.replace(/^(departamento|distrito|partido) (de )?(?=\S)/i, '')) // «Departamento Guaymallén»
    .filter((x, i, a) => a.findIndex((y) => llano(y) === llano(x)) === i)
    .join(', ');
// Qué clase de lugar es, según cómo figura en OpenStreetMap
const CLASE_DE = [
  [
    'traslado',
    /^railway:(station|halt|stop|tram_stop|platform|subway_entrance)|^public_transport:|^aeroway:|^amenity:(bus_station|ferry_terminal|taxi|car_rental)|^highway:bus_stop|^building:(train_station|transportation)|^(landuse|industrial):port/,
  ],
  ['compras', /^shop:|^landuse:retail|^amenity:marketplace/],
  ['comida', /^amenity:(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)/],
  ['museo', /^tourism:(museum|gallery)|^historic:|^amenity:(place_of_worship|arts_centre|theatre)|^building:(church|cathedral)/],
  ['verde', /^natural:|^leisure:(park|garden|nature_reserve|beach_resort)|^boundary:/],
  ['paseo', /^tourism:(attraction|viewpoint|theme_park|zoo|aquarium)|^aerialway:|^man_made:|^leisure:|^place:square/],
];
// Algunas terminales y puertos figuran como predio industrial, o vienen de un enlace que solo trae el nombre
const POR_NOMBRE = /^(terminal|terrapuerto|aeropuerto|aeroparque|puerto (de|del|comercial|maritimo)|estacion (?!de servicio))\b/;
const claseLugar = (k, v, nombre) => {
  const c = CLASE_DE.find((x) => x[1].test(`${k}:${v}`));
  if (c) return c[0];
  return !/^(highway|place)$/.test(k) && POR_NOMBRE.test(llano(nombre || '')) ? 'traslado' : 'otro';
};

/* ---- Direcciones copiadas de Google Maps ---- */
// Google escribe «San Ignacio 500, Y 300, Quilicura, Región Metropolitana, Chile». Con el código postal, la región o el local,
// el buscador de OpenStreetMap no encuentra nada: se separan las partes y se prueba con las que sirven.
const PAIS = /^(argentina|chile|peru|bolivia|uruguay|paraguay|brasil|brazil)$/,
  UNIDAD =
    /^(local|loc|piso|oficina|ofic|of|dpto|depto|dto|departamento|torre|block|bloque|nivel|interior|int|tienda|stand|[a-z]{1,2})[. ]*(n[°ºo]?\.? ?)?#?\d+ ?[a-z]?$/,
  REGION = /^(region|provincia|departamento|prov\.?|partido)( |$)/,
  VIA =
    /^(av|avda|avenida|calle|pasaje|pje|psje|jr|jiron|paseo|camino|ruta|autopista|malecon|bulevar|boulevard|diagonal|alameda|carretera|costanera)\b/,
  ALTURA = /^(.*[^\d\s])\s+(\d{1,5})\s?[a-z]?$/i,
  SIN_ALTURA = /^(.*\S)\s+s\/n[°º]?$/i, // «Juan B. Alberdi s/n»
  PLUS = /^[23456789cfghjmpqrvwx]{4,8}\+[23456789cfghjmpqrvwx]{2,3}\s*/i;
function partirDireccion(tx) {
  const l = [];
  let k = -1; // qué parte es la calle con su número
  for (const parte of (tx || '').split(/[,;\r\n]+/)) {
    let p = parte
      .replace(PLUS, '')
      .replace(/\s+(n[°º]\.?|nro\.?|#)\s*(?=\d)/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!p) continue;
    if (l.length) {
      if (/^\d+$/.test(p)) {
        if (k < 0 && p.length < 6 && !/\d/.test(l[l.length - 1])) k = l.push(`${l.pop()} ${p}`) - 1; // «San Ignacio, 500»
        continue;
      }
      const n = llano(p);
      if (PAIS.test(n) || UNIDAD.test(n) || REGION.test(n)) continue;
      p = p.replace(/^[a-z]?\d{4,8}[a-z]{0,3}\s+(?=\D)/i, ''); // código postal: «8340518 Santiago», «Lima 15001»
      if (k >= 0 || !VIA.test(n)) p = p.replace(k >= 0 ? /\s+\d{4,7}$/ : /\s+\d{5,7}$/, '');
    }
    if (l.some((x) => llano(x) === llano(p))) continue;
    l.push(p);
    if (k < 0 && (ALTURA.test(p) || SIN_ALTURA.test(p))) k = l.length - 1;
  }
  const [, calle = '', numero = ''] = (k >= 0 && (l[k].match(ALTURA) || l[k].match(SIN_ALTURA))) || [];
  return { limpia: l.join(', '), nombre: k ? l[0] || '' : '', calle, numero, zona: l[Math.max(k, 0) + 1] || '' };
}
// Lo que conviene preguntarle al buscador, de lo más exacto a lo más amplio
function busquedas({ limpia, nombre, calle, numero, zona }) {
  const con = (x) => [x, zona].filter(Boolean).join(', '),
    l = nombre ? [con(nombre), nombre] : [];
  if (numero) l.push(con(`${calle} ${numero}`), ...(VIA.test(llano(calle)) ? [] : [con(`Avenida ${calle} ${numero}`)]), con(calle));
  else l.push(calle ? con(calle) : limpia);
  const b = nombre.replace(/^(barrio|b[°ºo]\.?)\s+/i, ''); // muchos barrios figuran como «B°»
  if (b !== nombre) l.push(b);
  return l.filter((x, i) => x && l.indexOf(x) === i);
}
// Cuánto se parece un resultado a lo que se escribió; 0 = nada
const PALABRA_VIA = /^(av|avda|avenida|calle|pasaje|jr|jiron|de|del|la|el|los|las|y)$/;
const trozos = (s) => (llano(s).match(/[a-z\d]+/g) || []).filter((x) => !PALABRA_VIA.test(x));
const contiene = (a, b) => {
  const x = trozos(a),
    y = trozos(b);
  return !!y.length && y.every((z) => x.includes(z));
};
function parecido(x, { nombre, calle, numero, zona }) {
  let p = 0;
  if (nombre && contiene(x.nom, nombre)) p = trozos(x.nom).length === trozos(nombre).length ? 3 : 2;
  if (numero && contiene(x.via, calle)) p = Math.max(p, x.num === numero ? 3 : x.aprox ? 1.5 : 0);
  if (p && zona && contiene(`${x.dir} ${x.sub}`, zona)) p += 1;
  return p && p + (x.mayor ? 0.5 : x.nom ? 0 : 0.25);
}
// ¿Es ese lugar, para marcarlo sin preguntar? La misma calle y número en otra comuna no alcanza.
function esSeguro(x, d) {
  const sinNombre = { ...d, nombre: '' },
    p = parecido(x, sinNombre);
  return parecido(x, { ...d, numero: '' }) >= 1.5 || (p >= 1.5 && (!d.zona || p > parecido(x, { ...sinNombre, zona: '' })));
}

export {
  ESTACION,
  busquedas,
  claseLugar,
  comoFigura,
  direccionDe,
  esSeguro,
  kmEntre,
  mejorCiudad,
  mejorEstacion,
  parecido,
  partirDireccion,
  quedaEn,
};

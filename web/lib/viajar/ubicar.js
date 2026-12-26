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
const direccionDe = ({ calle, numero, comuna, ciudad }) =>
  [[calle, calle && numero].filter(Boolean).join(' '), comuna, ciudad]
    .filter(Boolean)
    .filter((x, i, a) => a.findIndex((y) => llano(y) === llano(x)) === i)
    .join(', ');
// Qué clase de lugar es, según cómo figura en OpenStreetMap
const CLASE_DE = [
  ['compras', /^shop:|^landuse:retail|^amenity:marketplace/],
  ['comida', /^amenity:(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)/],
  ['museo', /^tourism:(museum|gallery)|^historic:|^amenity:(place_of_worship|arts_centre|theatre)|^building:(church|cathedral)/],
  ['verde', /^natural:|^leisure:(park|garden|nature_reserve|beach_resort)|^boundary:/],
  ['paseo', /^tourism:(attraction|viewpoint|theme_park|zoo|aquarium)|^aerialway:|^man_made:|^leisure:|^place:square/],
];
const claseLugar = (k, v) => (CLASE_DE.find((x) => x[1].test(`${k}:${v}`)) || ['otro'])[0];

export { ESTACION, claseLugar, comoFigura, direccionDe, kmEntre, mejorCiudad, mejorEstacion, quedaEn };

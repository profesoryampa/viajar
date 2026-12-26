/* Salas VIP de los aeropuertos: cuáles hay, dónde están y si se entra con Visa o con American Express.
   Revisado el 26/12/2026 en las webs de las salas (AMAE, Pacific Club, The Club) y de las redes que usa cada tarjeta:
   DragonPass (Visa Airport Companion) y Priority Pass (American Express). Sin importaciones, para poder probarlo solo. */

// nac / int: para vuelos dentro del país o al exterior. h: horario local (sin h = las 24 horas).
// v: Visa · pp: Amex con Priority Pass · b: Amex de un banco argentino · paga: precio en la puerta · desde: horas antes del vuelo
const AMAE = 'https://www.amaelounge.com/nuestros-salones/';
const PACIFIC = 'https://www.salonesvip.cl/';
const SALAS = {
  salta: {
    web: AMAE,
    cerrada: 'La única sala, AMAE Lounge, está cerrada por obras y todavía no tiene fecha de reapertura.',
  },
  mendoza: {
    web: AMAE,
    nac: { v: 1, pp: 1, b: 1, s: [{ n: 'AMAE Lounge', d: 'después del control, entre las puertas 3 y 4', h: ['06:30', '22:00'] }] },
    int: { no: 'La sala es solo para vuelos dentro de Argentina.' },
  },
  'santiago de chile': {
    web: PACIFIC,
    nac: {
      v: 1,
      pp: 1,
      s: [
        { n: 'Pacific Club', d: 'al lado de la puerta B05' },
        { n: 'Pacific Club', d: 'en el pasillo entre las puertas A08 y A17' },
      ],
    },
    int: {
      no: 'En la terminal internacional no encontré salas para estas tarjetas: la de Priority Pass es solo para quienes vuelan con SkyTeam, y las demás se pagan.',
    },
  },
  iquique: {
    web: PACIFIC,
    nac: { v: 1, pp: 1, s: [{ n: 'Pacific Club', d: 'segundo piso, después del control, frente a la puerta 2', h: ['07:00', '22:00'] }] },
  },
  lima: {
    web: 'https://theclubairportlounges.com/es/airports/lima-jorge-chavez-international',
    int: {
      pp: 1,
      paga: 'US$ 55',
      desde: 3,
      s: [
        { n: 'The Club', d: 'si embarcan por las puertas B o C' },
        { n: 'The Club', d: 'si embarcan por la puerta D', h: ['09:00', '01:00'] },
      ],
    },
    nac: { pp: 1, paga: 'US$ 44', desde: 3, s: [{ n: 'The Club', d: 'en el entrepiso, después del control' }] },
  },
};

const min = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5);
// ¿Está abierta una hora antes de que salga el vuelo? Sin hora cargada no se avisa nada
function abierta(sala, sale) {
  if (!sala.h || !sale) return true;
  const [a, b] = sala.h.map(min),
    x = (min(sale) - 60 + 1440) % 1440;
  return a < b ? x >= a && x <= b : x >= a || x <= b;
}

const clave = (c) =>
  (c || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/* Un punto por cada aeropuerto donde esperan: el de salida y el de cada escala.
   partes: [{ de, a, sale, llega, inter }], con inter = true / false, o null si no se sabe. */
function puntosSala(partes) {
  return partes.map((p, i) => {
    const antes = partes[i - 1],
      a = SALAS[clave(p.de)],
      espera = antes && antes.llega && p.sale ? (min(p.sale) - min(antes.llega) + 1440) % 1440 : null,
      r = {
        ciudad: p.de,
        inter: p.inter,
        sale: p.sale,
        escala: i > 0,
        espera,
        // Llegan del exterior y siguen dentro del país: antes pasan por Migraciones y Aduana
        entra: !!antes && antes.inter === true && p.inter === false,
        web: a && a.web,
      };
    if (!a) return { ...r, est: 'nose' };
    if (a.cerrada) return { ...r, est: 'cerrada', tx: a.cerrada };
    const x = p.inter == null ? null : a[p.inter ? 'int' : 'nac'];
    if (!x) return { ...r, est: 'nose' };
    if (x.no) return { ...r, est: 'no', tx: x.no };
    return {
      ...r,
      est: 'hay',
      visa: !!x.v,
      pp: !!x.pp,
      banco: !!x.b,
      paga: x.paga,
      desde: x.desde,
      salas: x.s.map((s) => ({ ...s, abierta: abierta(s, p.sale) })),
    };
  });
}

// Con cuáles se entra, en pocas palabras
const conQue = (p) =>
  p.est === 'cerrada'
    ? 'cerrada por obras'
    : p.est === 'no'
      ? 'no hay para estas tarjetas'
      : p.est === 'nose'
        ? 'sin datos'
        : !p.salas.some((s) => s.abierta)
          ? 'cerrada a la hora de su vuelo'
          : [p.visa && 'con Visa', p.banco ? 'con American Express' : p.pp && 'con American Express que tenga Priority Pass']
              .filter(Boolean)
              .join(' y ') + (p.visa ? '' : '; con Visa, no');

// Cuántas entradas sin cargo por año publica cada tarjeta emitida en Argentina: [tarjeta, pases, detalle, fuente]
const PASES_VISA = [
  [
    'Santander Visa Black',
    '6',
    'El pase es personal: no se puede prestar.',
    'https://ayuda.santander.com.ar/664FPVQBZJ-1/article/DTYVW9XYG2-que-consiste-servicio-visa-airport-companion/',
  ],
  [
    'Galicia Visa Signature',
    '4',
    'Titular, que puede hacer entrar a otra persona gastando otro pase.',
    'https://www.galicia.ar/personas/tarjetas/beneficios-viajes',
  ],
  [
    'BBVA Visa Signature',
    '4',
    'Titular y quien lo acompañe; las adicionales ya no tienen pases propios. Dato de prensa.',
    'https://www.infoviajera.com/2026/08/el-banco-bbva-elimina-el-acceso-a-salas-vip-para-tarjetas-visa-de-adicionales/',
  ],
  [
    'Comafi Visa Signature',
    '3',
    'Titular, y otros 3 para cada adicional. No sirven para invitar.',
    'https://www.comafi.com.ar/175-Tarjeta-Visa-Signature.product.aspx',
  ],
];
const AX = 'https://www.americanexpress.com/ar/';
const PASES_PP = [
  [
    'The Platinum Card',
    'Priority Pass',
    'Hay que pedir la membresía. Pregunten cuántas personas entran sin cargo.',
    AX + 'beneficios/the-platinum-card/',
  ],
  ['The Gold Card', '2', 'También con Priority Pass, que hay que pedir.', AX + 'tarjetas-de-compra/the-gold-card/'],
];
const DOM = AX + 'network/beneficios/aeropuertos-domesticos.html';
const PASES_BANCO = [
  ['Santander Black y Patagonia Icon', '8', '', DOM],
  ['Galicia Eminent Élite', '5', '', DOM],
  ['Galicia Icon y Macro Icon', '4', '', DOM],
  ['Santander, Galicia y Patagonia Platinum', '4', '', DOM],
  ['Macro Platinum', '2', '', DOM],
  ['Platinum Credit Card Aerolíneas Plus', '2', 'La emite American Express.', AX + 'beneficios/the-platinum-credit-card-aerolineas-plus/'],
];

export { PASES_BANCO, PASES_PP, PASES_VISA, SALAS, abierta, conQue, puntosSala };

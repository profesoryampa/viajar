/* ============ Fichas de transporte urbano ============ */
const TRANSPORTE = [
  {
    k: ['buenos aires', 'caba', 'capital federal'],
    medios: 'Subte, colectivos, trenes, Premetro y Ecobici',
    pago: 'Tarjeta SUBE (se compra y se carga en kioscos, estaciones y con la app SUBE). El subte y varias líneas de colectivo también aceptan tarjeta contactless, celular con NFC o QR. No se paga en efectivo.',
    apps: 'BA Cómo Llego, Google Maps, Moovit',
  },
  {
    k: ['cordoba', 'córdoba'],
    medios: 'Colectivos urbanos y trolebuses',
    pago: 'Tarjeta SUBE; muchas unidades aceptan también contactless y QR. No se paga en efectivo.',
    apps: 'Tu Bondi, Moovit',
  },
  {
    k: ['mendoza'],
    medios: 'Colectivos (Mendotran) y Metrotranvía',
    pago: 'Tarjeta SUBE. No se paga en efectivo.',
    apps: 'Mendotran, Moovit',
  },
  {
    k: ['rosario'],
    medios: 'Colectivos urbanos y bicis públicas',
    pago: 'Tarjeta SUBE. No se paga en efectivo.',
    apps: 'MOVI Rosario, Moovit',
  },
  {
    k: ['bariloche', 'san carlos de bariloche'],
    medios: 'Colectivos (Mi Bus)',
    pago: 'Tarjeta SUBE. Conviene llevarla cargada: en zonas alejadas cuesta encontrar dónde cargar.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['salta'],
    medios: 'Colectivos SAETA',
    pago: 'Tarjeta SAETA (se consigue y se carga en puntos de venta habilitados). No se paga en efectivo.',
    apps: 'SAETA, Moovit',
  },
  {
    k: ['mar del plata', 'ushuaia', 'san salvador de jujuy', 'jujuy', 'neuquen', 'neuquén'],
    medios: 'Colectivos urbanos',
    pago: 'Tarjeta SUBE. No se paga en efectivo.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['santiago', 'santiago de chile'],
    medios: 'Metro, buses Red y Tren Nos',
    pago: 'En el Metro, tarjeta Visa o Mastercard sin contacto directo en el molinete, o tarjeta Bip! (se compra y carga en las estaciones). Los buses aceptan Bip! o QR desde la app, no efectivo.',
    apps: 'Red Movilidad, Google Maps, Moovit',
  },
  {
    k: ['montevideo'],
    medios: 'Ómnibus urbanos',
    pago: 'Tarjeta STM (más barato y permite combinaciones) o efectivo arriba del ómnibus.',
    apps: 'Cómo ir, Moovit',
  },
  {
    k: ['rio de janeiro', 'río de janeiro', 'rio'],
    medios: 'Metro, VLT (tranvía), BRT y ómnibus',
    pago: 'Tarjeta Jaé o Riocard Mais según el medio; el metro acepta tarjeta contactless directo en el molinete.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['sao paulo', 'são paulo', 'san pablo'],
    medios: 'Metro, trenes CPTM y ómnibus',
    pago: 'Bilhete Único o tarjeta TOP; en el metro también boleto QR. Los ómnibus aceptan efectivo.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['iquique'],
    medios: 'Micros y taxis colectivos',
    pago: 'Lleven efectivo en pesos chilenos y pregunten la tarifa antes de subir: no encontré una tarifa ni un medio de pago oficial actualizado.',
    apps: 'Uber, Google Maps',
  },
  {
    k: ['arica'],
    medios: 'Micros y taxis colectivos',
    pago: 'En las micros se implementó en 2026 el pago con tarjeta y código QR (Kupos). Lleven también efectivo para los colectivos y confirmen la tarifa.',
    apps: 'Google Maps',
  },
  {
    k: ['tacna'],
    medios: 'Combis, micros y taxis',
    pago: 'Lleven soles en monedas. En 2026 el pasaje urbano rondaba S/ 1 a S/ 1,50. En los taxis sin app, acuerden el precio antes de subir.',
    apps: 'Uber, Google Maps',
  },
  {
    k: ['arequipa'],
    medios: 'Buses del SIT, combis y taxis',
    pago: 'Lleven soles en monedas. En 2026 el pasaje iba de S/ 1 a S/ 1,30 según la empresa, con pedidos de aumento. De noche conviene pedir taxi por app.',
    apps: 'Uber, inDrive, Google Maps',
  },
  {
    k: ['lima'],
    medios: 'Metropolitano, corredores, Metro y combis',
    pago: 'Tarjeta recargable para Metropolitano y corredores; el Metro usa su propia tarjeta. Las combis se pagan en efectivo.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['la paz'],
    medios: 'Mi Teleférico, PumaKatari y minibuses',
    pago: 'Teleférico: boleto en efectivo en la estación o tarjeta recargable. Minibuses: efectivo, con cambio chico.',
    apps: 'Google Maps',
  },
  {
    k: ['bogota', 'bogotá'],
    medios: 'TransMilenio y buses SITP',
    pago: 'Tarjeta TuLlave (se compra y carga en estaciones). No se paga en efectivo.',
    apps: 'TransMiApp, Moovit',
  },
  {
    k: ['ciudad de mexico', 'ciudad de méxico', 'cdmx', 'mexico df'],
    medios: 'Metro, Metrobús, Trolebús, Cablebús y Ecobici',
    pago: 'Tarjeta de Movilidad Integrada (se compra en taquillas y máquinas del Metro); el Metrobús acepta también tarjeta bancaria contactless.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['asuncion', 'asunción'],
    medios: 'Colectivos',
    pago: 'Billetaje electrónico: tarjetas Jaha o Más. No se paga en efectivo.',
    apps: 'Moovit',
  },
  {
    k: ['madrid'],
    medios: 'Metro, autobuses EMT y Cercanías',
    pago: 'Tarjeta Multi (recargable, sirve para varios viajeros) o tarjeta bancaria contactless. Hay abono turístico por días.',
    apps: 'Google Maps, EMT Madrid',
  },
  {
    k: ['barcelona'],
    medios: 'Metro, autobuses, tranvía y Rodalies',
    pago: 'T-casual (10 viajes, una persona) o Hola Barcelona (ilimitado por días). Se compran en máquinas del metro.',
    apps: 'TMB App, Google Maps',
  },
  {
    k: ['paris', 'parís'],
    medios: 'Metro, RER, autobuses y tranvía',
    pago: 'Tarjeta Navigo Easy recargable o boletos en el celular con la app oficial.',
    apps: 'Bonjour RATP, Citymapper',
  },
  {
    k: ['londres', 'london'],
    medios: 'Underground, buses, Overground y DLR',
    pago: 'Tarjeta bancaria contactless u Oyster, con tope diario de gasto. Los buses no aceptan efectivo.',
    apps: 'TfL Go, Citymapper',
  },
  {
    k: ['roma', 'rome'],
    medios: 'Metro, autobuses y tranvía',
    pago: 'Boleto BIT (100 minutos) o Tap&Go con tarjeta contactless en molinetes y validadores.',
    apps: 'Google Maps, Moovit',
  },
  {
    k: ['nueva york', 'new york', 'nyc'],
    medios: 'Subway y buses MTA',
    pago: 'OMNY: se apoya la tarjeta contactless o el celular, con tope semanal de gasto.',
    apps: 'Google Maps, Citymapper',
  },
];
const norm = (s) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(',')[0]
    .trim();
const ficha = (c) => TRANSPORTE.find((f) => f.k.some((k) => norm(k) === norm(c)));

export { ficha, norm };

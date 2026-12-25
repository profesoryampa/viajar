/* Equipaje por aerolínea y consejos de viaje. Datos revisados en diciembre de 2026: las reglas cambian,
   por eso cada una dice de dónde sale y la app siempre pide confirmar en la reserva. */

const Equipaje = (() => {
  // p: lo incluido en la tarifa más barata · m: valija de cabina · b: bodega. d = nacional, i = internacional (kg)
  const AERO = [
    {
      n: 'JetSMART',
      re: /jetsmart|\b(JA|WJ|JZ) ?\d{3,4}\b/i,
      p: { cm: '45 × 35 × 25', kg: 10 },
      m: { cm: '55 × 35 × 25', d: 10, i: 10 },
      b: { cm: '158 cm sumando alto, ancho y profundidad', d: 23, i: 23 },
      web: 'https://jetsmart.com/ar/es/opcionales',
      fte: 'según su web, dic. 2026',
      extra: 'De 23 a 32 kg cobran un monto fijo por exceso; más de 32 kg no se acepta.',
      // precios «desde» de su web: con el pasaje, después por la web, en el mostrador y en la puerta
      $: {
        argentina: { mon: 'ARS', m: [9990, 14890, 14890, 21000], b: [12590, 18590, 20500, 21000] },
        chile: { mon: 'CLP', m: [12900, 17400, 30000, 34000], b: [13000, 16800, 30000, 34000] },
        peru: { mon: 'USD', m: [7.5, 11.5, 25, 25], b: [8, 12, 25, 32] },
        inter: { mon: 'USD', m: [27.5, 37.5, 60, 65], b: [27.5, 37.5, 60, 65] },
      },
    },
    {
      n: 'Aerolíneas Argentinas',
      re: /aerol[ií]neas argentinas|\bAR ?\d{4}\b/i,
      p: { cm: '', kg: 3 },
      m: { cm: '55 × 35 × 25', d: 8, i: 10 },
      b: { cm: '', d: 15, i: 23 },
      web: 'https://www.aerolineas.com.ar/',
      fte: 'según notas de prensa de 2025 y 2026',
    },
    {
      n: 'LATAM',
      re: /latam|\b(LA|JJ|LP) ?\d{3,4}\b/i,
      p: { cm: '45 × 35 × 20', kg: null },
      m: { cm: '55 × 35 × 25', d: 10, i: 10 },
      b: { cm: '', d: 23, i: 23 },
      web: 'https://www.latamairlines.com/ar/es',
      fte: 'según prensa de 2025',
    },
    {
      n: 'Flybondi',
      re: /flybondi|\bFO ?\d{4}\b/i,
      p: { cm: '40 × 30 × 20', kg: 6 },
      m: { cm: '55 × 45 × 25', d: 9, i: 9 },
      b: { cm: '', d: 20, i: 20 },
      web: 'https://flybondi.com/ar',
      fte: 'según prensa de 2025',
    },
    { n: 'SKY', re: /\bsky\b|\bH2 ?\d{3,4}\b/i, web: 'https://www.skyairline.com/' },
  ];
  const de = (it) => {
    const el = it.aero && AERO.find((a) => a.n === it.aero);
    if (el) return el;
    const tx = (it.notas || '') + ' ' + it.opciones.map((o) => o.proveedor).join(' ');
    return AERO.find((a) => a.re.test(tx)) || null;
  };
  // Qué conviene avisar según lo que compraron y lo que piensan llevar
  function avisos(it, n, inter) {
    const a = de(it),
      e = it.eq,
      r = [];
    if (!e) return r;
    const kP = a && a.p && a.p.kg,
      kM = a && a.m && a.m[inter ? 'i' : 'd'],
      kB = a && a.b && a.b[inter ? 'i' : 'd'];
    if (e.kgP && kP && e.kgP > kP) r.push(`La mochila pesa ${e.kgP} kg y el máximo es ${kP}: saquen ${+(e.kgP - kP).toFixed(1)} kg.`);
    if (e.kgM && !e.mano) r.push('Piensan llevar valija de mano, pero no figura comprada: agréguenla antes de ir al aeropuerto.');
    else if (e.kgM && kM && e.kgM > kM)
      r.push(`La valija de mano pesa ${e.kgM} kg y el máximo es ${kM}: saquen ${+(e.kgM - kM).toFixed(1)} kg o pásenlos a bodega.`);
    if (e.kgB && !e.bod) r.push('Piensan despachar una valija, pero no figura comprada: agréguenla antes de ir al aeropuerto.');
    else if (e.kgB > 32) r.push(`La valija de bodega pesa ${e.kgB} kg: con más de 32 no la aceptan. Repartan en dos.`);
    else if (e.kgB && kB && e.kgB > kB)
      r.push(`La valija de bodega pesa ${e.kgB} kg y el máximo es ${kB}: van a cobrar exceso por ${+(e.kgB - kB).toFixed(1)} kg.`);
    if (e.mano > n) r.push(`Hay ${e.mano} valijas de mano para ${n} viajero${n > 1 ? 's' : ''}: suele permitirse una por persona.`);
    return r;
  }
  return { de, avisos, AERO };
})();

/* Consejos: [clave, título, países que lo activan (vacío = siempre), lista]. HTML propio, no entra texto del usuario. */
const CONSEJOS = [
  [
    'equipaje',
    '🧳 Valija y peso',
    [],
    [
      'La tarifa más barata suele incluir <b>solo una mochila chica</b> que entre bajo el asiento. La valija de mano y la de bodega se pagan aparte.',
      '<b>Compren el equipaje junto con el pasaje o por la web.</b> En el mostrador y en la puerta de embarque cuesta bastante más.',
      'Si combinan varias aerolíneas o buses, armen la valija para <b>la regla más estricta de todas</b>.',
      'Pesen la valija en casa: súbanse a la balanza con y sin ella. Dejen 1 o 2 kg libres para la vuelta.',
      'Midan con ruedas y manijas incluidas: así la mide la aerolínea.',
      'Una sola valija de bodega compartida entre dos suele salir menos que dos de mano. Comparen antes de pagar.',
      'En la mochila, siempre con ustedes: documentos, plata, remedios, cargadores, baterías externas y una muda. Las <b>baterías externas no van en bodega</b>.',
      'En la cabina de vuelos internacionales, los líquidos van en envases de hasta 100 ml dentro de una bolsa transparente. Cuchillos, tijeras grandes y herramientas, en bodega.',
      'Pónganse lo más pesado (campera, zapatillas) para volar.',
    ],
  ],
  [
    'docs',
    '🛂 Documentos',
    [],
    [
      'Revisen hoy el vencimiento y el estado del DNI tarjeta de cada viajero. Uno roto o ilegible puede dejarlos sin viajar.',
      'Lleven también el <b>pasaporte</b> si está vigente: la Cancillería lo recomienda como respaldo ante pérdida o robo, y sirve para pedir el hospedaje sin impuestos.',
      'No cuenten con el DNI del celular ni con la constancia de trámite: lleven el documento físico.',
      'Guarden fotos de documentos, pasajes y seguro en el celular y en el mail, y una copia en papel aparte.',
      'Tengan a mano el pasaje de salida del país y la dirección del primer hospedaje: Migraciones puede pedirlos.',
      'Si viaja un menor, lleven el documento que prueba el vínculo. Si falta uno de los padres, hace falta su autorización.',
      'Contraten un <b>seguro de viaje</b> con traslado médico. Una guardia afuera puede costar más que todo el viaje.',
    ],
  ],
  [
    'chile',
    '🇨🇱 Entrar a Chile',
    ['chile'],
    [
      'Hagan la <b>declaración jurada del SAG</b> en las 48 horas antes de llegar: es gratis y va una por cada mayor de 18 años. <a href="https://www.ingresoachile.cl" target="_blank" rel="noopener">Completar el formulario ↗</a>',
      'Si entran con DNI, tiene que tener al menos 6 meses de vigencia, según el consulado de Chile.',
      '<b>No lleven fruta, verdura, carne, fiambres, lácteos ni miel sin declarar.</b> Revisan los equipajes y no declarar tiene multa. Terminen o tiren la comida antes del control. Ante la duda, declaren.',
      'Guarden la <b>tarjeta de la PDI</b> que les den al entrar: la piden al salir del país.',
      'El cruce por la cordillera puede cerrarse por el clima o demorar horas. Consulten el estado del paso el mismo día y no saquen conexiones ajustadas.',
      'En el bus, lleven a mano abrigo, agua, documentos y lapicera: hay que bajar a hacer los trámites.',
      'En verano Chile central y Argentina tienen la misma hora.',
    ],
  ],
  [
    'peru',
    '🇵🇪 Entrar a Perú',
    ['peru'],
    [
      'Los argentinos entran con <b>DNI vigente</b> o con pasaporte con al menos 6 meses de validez, según el <a href="https://clima.cancilleria.gob.ar/es/recomendaciones-utiles-para-el-turista" target="_blank" rel="noopener">consulado argentino en Lima ↗</a>. Autorizan hasta 90 días.',
      'Solo hay que llenar la <a href="https://www.sunat.gob.pe/orientacionaduanera/viajeros/formatos/DDJJ-Espanol.pdf" target="_blank" rel="noopener">declaración de equipaje ↗</a> si llevan algo para declarar.',
      'Asegúrense de que <b>registren la entrada</b> al cruzar y guarden el comprobante. Sin ese registro hay problemas al salir.',
      'Perú tiene <b>2 horas menos</b> que Argentina y Chile en enero. Los horarios de los pasajes son siempre los del lugar de salida.',
      'No lleven fruta a Tacna y Moquegua: hay controles por la mosca de la fruta.',
      'Tomen agua envasada o hervida, y cuidado con el hielo y las ensaladas en puestos callejeros.',
      'Acuerden el precio del taxi antes de subir, o usen una app: no hay taxímetro.',
    ],
  ],
  [
    'arica',
    '🚌 Cruzar de Arica a Tacna',
    ['arica', 'tacna'],
    [
      'Los buses y los <b>colectivos</b> (autos compartidos que salen al llenarse) parten del <b>Terminal Internacional</b> de Arica, al lado del nacional.',
      'El viaje dura cerca de una hora, más los trámites. En días de mucha gente la fila puede llevar varias horas: crucen a la mañana.',
      'El chofer suele juntar los documentos para la planilla. Cuenten que se los devuelvan a todos.',
      'Al salir de las terminales suelen cobrar una tasa chica: tengan monedas y guarden el recibo.',
      'Cambien solo lo necesario en la frontera. El horario del control puede variar: confírmenlo el día anterior con la empresa.',
    ],
  ],
  [
    'plata',
    '💵 Plata y pagos',
    [],
    [
      'Lleven <b>dólares en billetes sanos</b>, de cara grande y sin marcas ni roturas: los gastados no los aceptan o los pagan menos.',
      'Repartan: algo de efectivo, dos tarjetas distintas y una reserva escondida. Nunca todo en el mismo lugar.',
      'Avisen al banco que viajan y prueben que la tarjeta funcione en el exterior.',
      'Si el posnet pregunta, paguen <b>en la moneda del país</b>, no en pesos argentinos ni en dólares.',
      'Cambien en casas de cambio del centro. En el aeropuerto y en la calle conviene menos, y en la calle hay billetes falsos.',
      'En Chile y Perú, algunos hospedajes descuentan el impuesto a turistas extranjeros con pasaporte y comprobante de ingreso. <b>Pregúntenlo antes de reservar.</b>',
      'Carguen los gastos en la app en el momento: es la forma de llegar a fin de viaje con plata.',
      'Hay que declarar en Aduana si llevan 10.000 dólares o más por persona.',
    ],
  ],
  [
    'bus',
    '🌙 Buses largos',
    [],
    [
      'Un bus nocturno ahorra una noche de hospedaje, pero no pongan una excursión exigente a la mañana siguiente.',
      'Compren con empresas conocidas y viajen con lo de valor encima, no en el portaequipajes ni en el piso.',
      'Lleven abrigo aunque sea verano: el aire acondicionado va fuerte. También tapones, agua, comida y papel higiénico.',
      'Guarden el ticket de la valija despachada: sin él no la entregan.',
      'Confirmen <b>de qué terminal sale</b>: en Santiago y Lima hay varias.',
      'No dejen una conexión importante el mismo día que un bus con frontera.',
    ],
  ],
  [
    'ahorro',
    '🍲 Comer, dormir y moverse por menos',
    [],
    [
      'El <b>menú del mediodía</b> es la comida más barata del día: en Chile se llama “menú” o “colación” y en Perú “menú”.',
      'Los mercados municipales tienen comida casera a buen precio. Elijan los puestos con más gente local.',
      'Un hospedaje con cocina y desayuno puede ahorrar más que uno barato sin nada.',
      'Miren la ubicación: algo un poco más caro y céntrico ahorra taxis y tiempo.',
      'Comparen el precio final con limpieza e impuestos, y pregunten el precio directo al hospedaje.',
      'Reserven con cancelación gratis y vuelvan a mirar el precio una semana antes.',
      'Busquen el día gratis de los museos y las caminatas guiadas a la gorra.',
    ],
  ],
  [
    'seguridad',
    '🔒 Seguridad',
    [],
    [
      'En terminales, mercados y transporte público, la mochila va adelante y el celular guardado.',
      'Desconfíen de quien los “ayuda” con una mancha, un taxi o la valija: es una distracción común.',
      'De noche, pidan el auto por app desde adentro de un local y controlen la patente.',
      'Pregunten en el hospedaje qué zonas evitar.',
      'Compartan el itinerario con alguien en casa. En la app: “Exportar copia”.',
      'Descarguen los mapas sin conexión y consigan un chip local o eSIM.',
    ],
  ],
  [
    'emerg',
    '☎️ Emergencias',
    [],
    [
      '<b>Argentina:</b> 911 policía · 107 ambulancia.',
      '<b>Chile:</b> 133 Carabineros · 131 ambulancia · 132 bomberos.',
      '<b>Perú:</b> 105 policía · 106 ambulancia · 116 bomberos.',
      'Si pierden los documentos: denuncia policial y consulado argentino. Anoten su teléfono antes de salir.',
    ],
  ],
  [
    'altura',
    '⛰️ Altura y salud',
    ['arequipa', 'cusco', 'cuzco', 'puno', 'la paz', 'potosi', 'uyuni', 'san pedro de atacama'],
    [
      'Arequipa está a unos 2.300 metros: el primer día tomen agua, coman liviano, eviten el alcohol y caminen despacio.',
      'El <b>Cañón del Colca</b> pasa por miradores de más de 4.800 metros. Déjenlo para después de un par de noches en Arequipa, no para el día de llegada.',
      'Dolor de cabeza fuerte, vómitos o falta de aire en reposo: bajen y consulten a un médico.',
      'Con problemas del corazón, de los pulmones o embarazo, consulten antes de viajar.',
    ],
  ],
  [
    'sol',
    '☀️ Calor, sol y botiquín',
    [],
    [
      'En la costa del Pacífico y en altura el sol quema aunque esté nublado: protector, gorra y agua.',
      'Botiquín: analgésico, antidiarreico, sales de rehidratación, curitas y sus remedios habituales con receta y caja.',
      'Pregunten a su médico con tiempo por las vacunas.',
      'En la costa, sepan cuál es la vía de evacuación por tsunami: está señalizada.',
    ],
  ],
  [
    'vuelta',
    '🏠 Volver a Argentina',
    ['chile', 'peru', 'bolivia', 'uruguay', 'paraguay', 'brasil'],
    [
      'Pueden traer compras sin impuestos por <b>USD 500 por persona en avión</b> y <b>USD 300 por tierra</b>. Sobre lo que pase de eso se paga el 50 %. Guarden las facturas.',
      'No traigan fruta, verdura, carne, fiambres, lácteos ni miel.',
      'Si despacharon valija y hacen escala, pregunten dónde se retira: suele ser en la primera ciudad argentina, para pasar por Aduana, y hay que volver a despacharla.',
    ],
  ],
];
const PREPARAR = [
  ['doc', 'DNI y pasaporte vigentes, en buen estado'],
  ['seg', 'Seguro de viaje contratado'],
  ['eq', 'Equipaje de cada vuelo confirmado y pagado'],
  ['peso', 'Valijas pesadas y medidas'],
  ['sag', 'Declaración del SAG para entrar a Chile', 'chile'],
  ['per', 'Requisitos de Perú confirmados', 'peru'],
  ['mig', 'Pasajes de salida y primer hospedaje a mano'],
  ['tar', 'Banco avisado y tarjetas probadas en el exterior'],
  ['usd', 'Efectivo repartido en dos o tres lugares'],
  ['cop', 'Fotos de documentos y pasajes guardadas'],
  ['chip', 'Chip, eSIM o roaming resuelto'],
  ['map', 'Mapas descargados sin conexión'],
  ['bot', 'Botiquín y remedios habituales'],
  ['cal', 'Avisos de check-in pasados al calendario'],
  ['casa', 'Casa: gas, llaves, plantas y vencimientos'],
];

export { CONSEJOS, Equipaje, PREPARAR };

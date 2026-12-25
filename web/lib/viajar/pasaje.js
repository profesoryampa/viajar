/* Lee una captura de un pasaje (vuelo, bus, tren, barco) y extrae los datos del tramo.
   El reconocimiento de texto corre en el dispositivo: la imagen no se envía a ningún servidor. */

const Pasaje = (() => {
  const IATA = {
    EZE: 'Buenos Aires',
    AEP: 'Buenos Aires',
    BUE: 'Buenos Aires',
    COR: 'Córdoba',
    MDZ: 'Mendoza',
    SLA: 'Salta',
    JUJ: 'San Salvador de Jujuy',
    TUC: 'Tucumán',
    IGR: 'Puerto Iguazú',
    BRC: 'Bariloche',
    USH: 'Ushuaia',
    FTE: 'El Calafate',
    NQN: 'Neuquén',
    ROS: 'Rosario',
    MDQ: 'Mar del Plata',
    PSS: 'Posadas',
    CNQ: 'Corrientes',
    RES: 'Resistencia',
    REL: 'Trelew',
    CRD: 'Comodoro Rivadavia',
    PMY: 'Puerto Madryn',
    RGL: 'Río Gallegos',
    RGA: 'Río Grande',
    UAQ: 'San Juan',
    LUQ: 'San Luis',
    IRJ: 'La Rioja',
    CTC: 'Catamarca',
    SDE: 'Santiago del Estero',
    FMA: 'Formosa',
    BHI: 'Bahía Blanca',
    AFA: 'San Rafael',
    CPC: 'San Martín de los Andes',
    EQS: 'Esquel',
    RSA: 'Santa Rosa',
    SCL: 'Santiago de Chile',
    ANF: 'Antofagasta',
    IQQ: 'Iquique',
    CJC: 'Calama',
    PMC: 'Puerto Montt',
    PUQ: 'Punta Arenas',
    LSC: 'La Serena',
    CCP: 'Concepción',
    MVD: 'Montevideo',
    PDP: 'Punta del Este',
    ASU: 'Asunción',
    GRU: 'São Paulo',
    CGH: 'São Paulo',
    VCP: 'Campinas',
    GIG: 'Rio de Janeiro',
    SDU: 'Rio de Janeiro',
    FLN: 'Florianópolis',
    IGU: 'Foz do Iguaçu',
    CWB: 'Curitiba',
    POA: 'Porto Alegre',
    SSA: 'Salvador de Bahía',
    REC: 'Recife',
    MCZ: 'Maceió',
    NAT: 'Natal',
    FOR: 'Fortaleza',
    BPS: 'Porto Seguro',
    BSB: 'Brasília',
    LIM: 'Lima',
    CUZ: 'Cusco',
    AQP: 'Arequipa',
    TCQ: 'Tacna',
    ARI: 'Arica',
    JUL: 'Juliaca',
    PIU: 'Piura',
    TRU: 'Trujillo',
    VVI: 'Santa Cruz de la Sierra',
    LPB: 'La Paz',
    CBB: 'Cochabamba',
    BOG: 'Bogotá',
    MDE: 'Medellín',
    CTG: 'Cartagena',
    ADZ: 'San Andrés',
    CLO: 'Cali',
    UIO: 'Quito',
    GYE: 'Guayaquil',
    PTY: 'Ciudad de Panamá',
    MEX: 'Ciudad de México',
    CUN: 'Cancún',
    PUJ: 'Punta Cana',
    HAV: 'La Habana',
    MIA: 'Miami',
    MCO: 'Orlando',
    JFK: 'Nueva York',
    EWR: 'Nueva York',
    LAX: 'Los Ángeles',
    MAD: 'Madrid',
    BCN: 'Barcelona',
    FCO: 'Roma',
    CIA: 'Roma',
    MXP: 'Milán',
    CDG: 'París',
    ORY: 'París',
    LHR: 'Londres',
    LGW: 'Londres',
    STN: 'Londres',
    LIS: 'Lisboa',
    AMS: 'Ámsterdam',
    FRA: 'Fráncfort',
  };
  const CIUDADES = [
    ...new Set(Object.values(IATA)),
    'Tilcara',
    'Humahuaca',
    'Purmamarca',
    'Cafayate',
    'La Quiaca',
    'Orán',
    'Tartagal',
    'Termas de Río Hondo',
    'Villa Carlos Paz',
    'Villa María',
    'Río Cuarto',
    'Merlo',
    'La Plata',
    'Tandil',
    'Pinamar',
    'Villa Gesell',
    'Necochea',
    'Junín',
    'San Nicolás',
    'Santa Fe',
    'Paraná',
    'Concordia',
    'Gualeguaychú',
    'Colón',
    'Rafaela',
    'El Bolsón',
    'Villa La Angostura',
    'El Chaltén',
    'Las Grutas',
    'Viedma',
    'Cipolletti',
    'Malargüe',
    'Uspallata',
    'Viña del Mar',
    'Valparaíso',
    'San Pedro de Atacama',
    'Ica',
    'Nazca',
    'Paracas',
    'Pucón',
    'Colonia del Sacramento',
    'Piriápolis',
    'Encarnación',
    'Ciudad del Este',
    'Villazón',
    'Uyuni',
    'Potosí',
    'Sucre',
    'Copacabana',
    'Puno',
    'Balneário Camboriú',
    'Búzios',
  ];
  const ALIAS = {
    'Buenos Aires': ['ezeiza', 'aeroparque', 'retiro', 'capital federal', 'caba'],
    'Santiago de Chile': ['santiago', 'terminal sur', 'terminal alameda', 'terminal san borja'],
    'San Salvador de Jujuy': ['jujuy'],
    'Rio de Janeiro': ['galeao'],
    'São Paulo': ['guarulhos', 'san pablo'],
    Tucumán: ['san miguel de tucuman'],
    'Puerto Iguazú': ['iguazu'],
    'Colonia del Sacramento': ['colonia'],
    Bariloche: ['san carlos de bariloche'],
  };
  // [texto buscado, nombre, medio, código de vuelo]
  const EMPRESAS = [
    ['jetsmart', 'JetSMART', 'avion', 'JA|WJ|JZ'],
    ['flybondi', 'Flybondi', 'avion', 'FO'],
    ['aerolineas argentinas', 'Aerolíneas Argentinas', 'avion', 'AR'],
    ['latam', 'LATAM', 'avion', 'LA|JJ|LP|4C'],
    ['sky airline', 'SKY', 'avion', 'H2|H8'],
    ['gol linhas', 'GOL', 'avion', 'G3'],
    ['azul linhas', 'Azul', 'avion', 'AD'],
    ['avianca', 'Avianca', 'avion', 'AV'],
    ['copa airlines', 'Copa', 'avion', 'CM'],
    ['iberia', 'Iberia', 'avion', 'IB'],
    ['air europa', 'Air Europa', 'avion', 'UX'],
    ['american airlines', 'American Airlines', 'avion', 'AA'],
    ['paranair', 'Paranair', 'avion', 'ZP'],
    ['boliviana de aviacion', 'BoA', 'avion', 'OB'],
    ['ryanair', 'Ryanair', 'avion', 'FR'],
    ['vueling', 'Vueling', 'avion', 'VY'],
    ['flecha bus', 'Flecha Bus', 'bus'],
    ['flechabus', 'Flecha Bus', 'bus'],
    ['andesmar', 'Andesmar', 'bus'],
    ['via bariloche', 'Vía Bariloche', 'bus'],
    ['chevallier', 'Chevallier', 'bus'],
    ['cata internacional', 'CATA Internacional', 'bus'],
    ['cata', 'CATA Internacional', 'bus'],
    ['crucero del norte', 'Crucero del Norte', 'bus'],
    ['rapido internacional', 'El Rápido Internacional', 'bus'],
    ['rapido argentino', 'El Rápido Argentino', 'bus'],
    ['balut', 'Balut', 'bus'],
    ['la veloz del norte', 'La Veloz del Norte', 'bus'],
    ['plusmar', 'Plusmar', 'bus'],
    ['tigre iguazu', 'Tigre Iguazú', 'bus'],
    ['expreso singer', 'Expreso Singer', 'bus'],
    ['urquiza', 'Urquiza', 'bus'],
    ['tramat', 'Tramat', 'bus'],
    ['central argentino', 'Central Argentino', 'bus'],
    ['turbus', 'Turbus', 'bus'],
    ['pullman bus', 'Pullman Bus', 'bus'],
    ['plataforma 10', 'Plataforma 10', 'bus'],
    ['busbud', 'Busbud', 'bus'],
    ['cruz del sur', 'Cruz del Sur', 'bus'],
    ['buquebus', 'Buquebus', 'barco'],
    ['colonia express', 'Colonia Express', 'barco'],
    ['trenes argentinos', 'Trenes Argentinos', 'tren'],
  ];
  const MES = {
    ene: 1,
    enero: 1,
    jan: 1,
    january: 1,
    feb: 2,
    febrero: 2,
    february: 2,
    mar: 3,
    marzo: 3,
    march: 3,
    abr: 4,
    abril: 4,
    apr: 4,
    april: 4,
    may: 5,
    mayo: 5,
    jun: 6,
    junio: 6,
    june: 6,
    jul: 7,
    julio: 7,
    july: 7,
    ago: 8,
    agosto: 8,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    set: 9,
    septiembre: 9,
    setiembre: 9,
    september: 9,
    oct: 10,
    octubre: 10,
    october: 10,
    nov: 11,
    noviembre: 11,
    november: 11,
    dic: 12,
    diciembre: 12,
    dec: 12,
    december: 12,
  };
  const meses = Object.keys(MES)
    .sort((a, b) => b.length - a.length)
    .join('|');
  // Quita tildes sin cambiar el largo, para que las posiciones coincidan con el original
  const plano = (s) => s.replace(/[\u00c0-\u024f]/g, (c) => c.normalize('NFD')[0]);
  const bajo = (s) => plano(s).toLowerCase();
  const p2 = (n) => String(n).padStart(2, '0');

  const NOMBRES = [];
  for (const c of CIUDADES) NOMBRES.push([bajo(c), c]);
  for (const [c, as] of Object.entries(ALIAS)) for (const a of as) NOMBRES.push([a, c]);
  NOMBRES.sort((a, b) => b[0].length - a[0].length);

  // Ciudades y códigos de aeropuerto en orden de aparición
  function lugares(txt) {
    const orig = plano(txt);
    let t = orig.toLowerCase();
    const hits = [];
    for (const [n, c] of NOMBRES) {
      const re = new RegExp('(^|[^a-z])(' + n.replace(/ /g, '\\s+') + ')(?![a-z])', 'g');
      t = t.replace(re, (m, pre, x, i) => {
        hits.push({ i: i + pre.length, c, cod: n === 'ezeiza' ? 'EZE' : n === 'aeroparque' ? 'AEP' : null });
        return pre + '#'.repeat(x.length);
      });
    }
    for (const m of orig.matchAll(/\b[A-Z]{3}\b/g)) if (IATA[m[0]]) hits.push({ i: m.index, c: IATA[m[0]], iata: true, cod: m[0] });
    return hits.sort((a, b) => a.i - b.i);
  }
  const par = (hs) => {
    const a = hs[0],
      b = a && hs.find((x) => x.c !== a.c);
    return b ? [a.c, b.c] : null;
  };

  function ruta(txt) {
    const lines = txt.split('\n');
    // 1) "Origen: X" / "Destino: Y" en la misma línea
    const eti = (re) => {
      for (const l of lines) {
        const m = bajo(l).match(re);
        if (!m) continue;
        const resto = l.slice(m.index + m[0].length),
          corte = bajo(resto).search(/\b(origen|destino|desde|hasta|llegada|salida|fecha|hora)\b/);
        const v = (corte >= 0 ? resto.slice(0, corte) : resto).trim(),
          k = lugares(v)[0];
        if (k) return k.c;
        const libre = v
          .replace(/[\d$].*$/, '')
          .replace(/[^\p{L}\s.'-]/gu, '')
          .trim();
        if (m[0].includes(':') && /^\p{Lu}\p{L}{2,}/u.test(libre) && libre.length <= 40) return libre;
      }
      return null;
    };
    const o = eti(/\b(origen|desde|from)\b\s*:?/),
      d = eti(/\b(destino|hasta|to)\b\s*:?/);
    if (o && d && o !== d) return [o, d];
    // 2) dos aeropuertos, 3) dos ciudades en la misma línea, 4) las dos primeras que aparezcan
    const hs = lugares(txt);
    let r = par(hs.filter((x) => x.iata));
    if (!r)
      for (const l of lines) {
        r = par(lugares(l));
        if (r) break;
      }
    r = r || par(hs);
    if (r) return r;
    const una = hs[0] && hs[0].c;
    // con una sola ciudad y sin etiqueta no se sabe si es origen o destino: mejor no adivinar
    return [o || (d && una !== d ? una : null) || null, d || (o && una !== o ? una : null) || null];
  }

  // Todos los números de vuelo de la captura, sin repetir
  function vuelosDe(txt) {
    const cods = EMPRESAS.map((e) => e[3])
      .filter(Boolean)
      .join('|');
    const v = [...new Set([...txt.matchAll(new RegExp(`\\b(${cods})[ -]?(\\d{3,4})\\b`, 'g'))].map((m) => m[1] + m[2]))];
    return v.length ? v : [...new Set([...txt.matchAll(/jetsmart\s*n[°º.]*\s*(\d{3,4})\b/gi)].map((m) => 'JA' + m[1]))]; // las agencias ponen «Jetsmart Nº 7731»
  }
  // Origen, destino y escalas. fijo = [origen, destino] cuando el tramo ya se conoce por el recorrido
  function rutaEscalas(txt, fijo) {
    const hs = lugares(txt),
      t = bajo(txt),
      dist = (l) => [...new Set(l.map((x) => x.c))],
      simple = () => [...ruta(txt), []];
    const pista =
      dist(hs.filter((x) => x.iata)).length > 2 ||
      vuelosDe(txt).length > 1 ||
      (/\b(escalas?|conexion(es)?|transbordo|stops?|layover)\b/.test(t) && !/\b(sin|0) escalas?\b/.test(t));
    if (!pista || dist(hs).length < 3) return simple();
    // ciudades nombradas como escala: "1 escala en Santiago", "Escala SCL 3h"
    const esEsc = (x) => /\b(escalas?|conexion|transbordo|espera)\b[^\d\n]*$/.test(t.slice(t.lastIndexOf('\n', x.i) + 1, x.i));
    let resto = hs.filter((x) => !esEsc(x));
    if (dist(resto).length < 2) resto = hs;
    const sec = resto.map((x) => x.c).filter((c, i, a) => c !== a[i - 1]);
    let O, D;
    const cad = cadena(txt);
    const f = fijo && fijo.map((n) => hs.find((x) => bajo(x.c) === canon(n))?.c);
    if (f && f[0] && f[1] && f[0] !== f[1]) [O, D] = f;
    else if (cad) {
      O = cad[0];
      D = cad[cad.length - 1];
    } else {
      O = sec[0];
      D = sec.lastIndexOf(sec[1]) > 1 ? sec[1] : sec[sec.length - 1];
      if (D === O) return simple();
    }
    // lo que aparece entre el origen y el destino
    let mids = cad && cad[0] === O && cad[cad.length - 1] === D ? cad.slice(1, -1) : [];
    for (let i = 0; i < sec.length && !mids.length; i++) {
      if (sec[i] !== O) continue;
      const j = sec.indexOf(D, i + 1);
      if (j > i + 1) mids = [...new Set(sec.slice(i + 1, j))].filter((c) => c !== O && c !== D);
    }
    if (!mids.length) mids = dist(hs.filter(esEsc)).filter((c) => c !== O && c !== D);
    if (!mids.length || mids.length > 3) return simple();
    return [
      O,
      D,
      mids.map((c) => {
        const a = [...new Set(hs.filter((x) => x.c === c && x.cod && x.cod !== 'BUE').map((x) => x.cod))];
        return { ciudad: c, cambio: a.length > 1 ? a.slice(0, 2).join(' → ') : '' };
      }),
    ];
  }
  // Vuelos encadenados, cada uno en su fila: LIM→SCL, SCL→MDZ, MDZ→SLA
  function cadena(txt) {
    const ps = [];
    for (const l of txt.split('\n')) {
      const c = lugares(l)
        .map((x) => x.c)
        .filter((x, i, a) => x !== a[i - 1]);
      if (c.length === 2 && !ps.some((p) => p[0] === c[0] && p[1] === c[1])) ps.push(c);
    }
    for (const ini of ps) {
      const via = [...ini];
      let sig;
      while ((sig = ps.find((p) => p[0] === via[via.length - 1] && !via.includes(p[1])))) via.push(sig[1]);
      if (via.length > 2 && !ps.some((p) => p[1] === via[0])) return via;
    }
    return null;
  }
  // Cuántos días pasan a lo largo de una serie de horarios
  const saltos = (hs) => {
    let d = 0;
    hs = hs.filter(Boolean);
    for (let i = 1; i < hs.length; i++) if (hs[i] < hs[i - 1]) d++;
    return d;
  };

  function fechas(txt, ref) {
    const t = bajo(txt),
      out = [];
    const add = (i, d, m, y) => {
      d = +d;
      m = +m;
      if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return;
      if (y) y = +y < 100 ? 2000 + +y : +y;
      else {
        // sin año: el más cercano a la fecha del viaje
        const r = new Date(ref + 'T12:00:00');
        y = [-1, 0, 1]
          .map((k) => r.getFullYear() + k)
          .sort((a, b) => Math.abs(new Date(a, m - 1, d) - r) - Math.abs(new Date(b, m - 1, d) - r))[0];
      }
      if (y < 2020 || y > 2100 || new Date(y, m - 1, d).getDate() !== d) return;
      const antes = t
        .slice(Math.max(0, i - 28), i)
        .split('\n')
        .pop();
      out.push({
        i,
        f: `${y}-${p2(m)}-${p2(d)}`,
        llega: /(llega|llegada|arribo)[^\d]*$/.test(antes),
        chk: /(disponible|check.?in)[^\d]*$/.test(antes),
        mal: /(disponible|check.?in|emision|emitido|compra|vence|vencimiento|nacimiento|hasta)[^\d]*$/.test(antes),
        bien: /(fecha|salida|ida|viaje|partida)[^\d]*$/.test(antes),
      });
    };
    for (const m of t.matchAll(/(^|[^\d])(20\d\d)-(\d\d)-(\d\d)(?!\d)/g)) add(m.index, m[4], m[3], m[2]);
    for (const m of t.matchAll(/(^|[^\d\/.,:-])(\d{1,2})[\/.-](\d{2})[\/.-](20\d\d|\d\d)(?!\d)/g)) add(m.index, m[2], m[3], m[4]);
    for (const m of t.matchAll(/(^|[^\d\/.,:-])(\d{1,2})\/(\d{2})(?![\d\/])/g)) add(m.index, m[2], m[3]);
    for (const m of t.matchAll(
      new RegExp(
        `(^|[^\\d:.,/])(\\d{1,2})[ \\t.\\-/]*(?:de[ \\t]+)?(${meses})\\b\\.?(?:[ \\t,\\-/]*(?:de[l]?[ \\t]+)?['’]?(20\\d\\d|\\d\\d)(?![\\d:.,]*\\d|[ \\t]*(?:hs?|:)))?`,
        'g',
      ),
    ))
      add(m.index, m[2], MES[m[3]], m[4]);
    for (const m of t.matchAll(new RegExp(`\\b(${meses})\\.?[ \\t]+(\\d{1,2}),?[ \\t]+(20\\d\\d)`, 'g')))
      add(m.index, m[2], MES[m[1]], m[3]);
    out.sort((a, b) => a.i - b.i);
    const chk =
      out
        .filter((x) => x.chk)
        .map((x) => x.f)
        .sort()[0] || null;
    const ok = out.filter((x) => !x.mal);
    const el = ok.find((x) => x.bien) || ok[0] || null;
    return {
      checkin: el && chk && chk <= el.f ? chk : null,
      fecha: el && el.f,
      llegadas: ok.filter((x) => x.llega).map((x) => x.f),
      otras: [...new Set(ok.map((x) => x.f))].filter((f) => el && f !== el.f),
    };
  }

  function horas(txt, nEsc = 0) {
    let t = bajo(txt);
    const lines = t.split('\n');
    const todas = (s) =>
      [...s.matchAll(/(^|[^\d:])([01]?\d|2[0-3])(?::([0-5]\d)|\.([0-5]\d)(?=[ \t]*hs?\b))(?!\d)(?:[ \t]*([ap])\.?[ \t]?m\b)?/g)]
        .filter((m) => !/(duracion|demora|espera|escala de)[^\d]*$/.test(s.slice(Math.max(0, m.index - 20), m.index + 1)))
        .map((m) => {
          let h = +m[2];
          if (m[5] === 'p' && h < 12) h += 12;
          if (m[5] === 'a' && h === 12) h = 0;
          return p2(h) + ':' + (m[3] || m[4]);
        });
    // la hora de la barra de estado del teléfono no es del pasaje
    const i0 = lines.findIndex((l) => l.trim());
    if (
      i0 >= 0 &&
      /^\s*\d{1,2}:\d\d\b/.test(lines[i0]) &&
      !lugares(txt.split('\n')[i0]).length &&
      todas(lines[i0]).length === 1 &&
      (/%|lte|[45]g|wifi/.test(lines[i0]) || todas(t).length >= 3)
    )
      t = lines.filter((_, i) => i !== i0).join('\n');
    const eti = (re) => {
      const m = t.match(re);
      return m ? todas(t.slice(m.index + m[0].length, m.index + m[0].length + 30))[0] : null;
    };
    const hs = todas(t);
    if (nEsc) {
      // sale, llega a la escala, sale de la escala… llega
      const k = 2 * (nEsc + 1);
      let v = hs;
      if (v.length === k + 2 && v[0] === v[2] && v[1] === v[v.length - 1]) v = v.slice(2); // resumen arriba + detalle abajo
      if (v.length === k) return { sale: v[0], llega: v[k - 1], esc: Array.from({ length: nEsc }, (_, i) => [v[2 * i + 1], v[2 * i + 2]]) };
      return { sale: v[0] || null, llega: v.length > 1 ? v[v.length - 1] : null, esc: [] };
    }
    // Salida + duración = llegada: así se distingue "08:00 hs" de viaje de un horario
    const min = (x) => +x.slice(0, 2) * 60 + +x.slice(3),
      ls = t.split('\n').map(todas),
      u = [...new Set(hs)],
      tri = [];
    for (const s of u)
      for (const l of u)
        for (const d of u)
          if (s !== l && d !== s && d !== l && hs.indexOf(s) >= 0 && (min(s) + min(d)) % 1440 === min(l))
            tri.push({
              s,
              l,
              d,
              junto: ls.some((x) => x.includes(s) && x.includes(l) && !x.includes(d)) || hs.indexOf(l) === hs.indexOf(s) + 1,
            });
    if (tri.length) {
      tri.sort((a, b) => b.junto - a.junto || min(a.d) - min(b.d));
      return { sale: tri[0].s, llega: tri[0].l };
    }
    const sale = eti(/\b(hora de salida|salida|sale|partida|embarque)\b/) || hs[0] || null;
    const llega = eti(/\b(hora de llegada|llegada|llega|arribo)\b/) || hs[hs.indexOf(sale) + 1] || null;
    return { sale, llega: llega !== sale ? llega : null };
  }

  function numero(s) {
    s = s.replace(/[.,]$/, '');
    if (/^\d{1,3}([.,]\d{3})+\d{2}$/.test(s)) s = s.slice(0, -2); // centavos en chiquito pegados: 95.00000
    const m = s.match(/^(.*)[.,](\d{1,2})$/);
    return m ? +(m[1].replace(/[.,]/g, '') + '.' + m[2]) : +s.replace(/[.,]/g, '');
  }
  function precio(txt) {
    const M = {
      us$: 'USD',
      u$s: 'USD',
      u$d: 'USD',
      usd: 'USD',
      r$: 'BRL',
      brl: 'BRL',
      '€': 'EUR',
      eur: 'EUR',
      ars: 'ARS',
      clp: 'CLP',
      uyu: 'UYU',
      pyg: 'PYG',
      bob: 'BOB',
      pen: 'PEN',
      cop: 'COP',
      $: 'ARS',
    };
    const k = 'us\\$|u\\$s|u\\$d|r\\$|usd|brl|eur|ars|clp|uyu|pyg|bob|pen|cop|€|\\$';
    const lines = bajo(txt).split('\n');
    const ps = [];
    lines.forEach((l, i) => {
      const add = (mon, n) => {
        const v = numero(n);
        if (v > 0)
          ps.push({
            v,
            mon: M[mon],
            total: /(^|[^b])total\b/.test(l) || /(^|[^b])total\b[^\d]*$/.test(lines[i - 1] || ''),
            mal: /cuota|impuesto|tasa|cargo|descuento|ahorr|subtotal|equipaje|asiento/.test(l),
            pp: /por (persona|adulto|pasajero)|c\/u/.test(l + ' ' + (lines[i + 1] || '')),
          });
      };
      for (const m of l.matchAll(new RegExp(`(${k})[ \\t]*(?:\\$[ \\t]*)?(\\d[\\d.,]*)`, 'g'))) add(m[1], m[2]);
      for (const m of l.matchAll(/(\d[\d.,]*)[ \t]*(usd|eur|ars|brl|€)(?![a-z])(?![ \t]*\d)/g)) add(m[2], m[1]);
    });
    const ok = ps.filter((p) => !p.mal);
    return ok.filter((p) => p.total).pop() || ok.sort((a, b) => b.v - a.v)[0] || null;
  }

  // Varias tarifas en la misma captura: Semicama / Cama, Light / Plus…
  const CLASES =
    'semi ?cama|cama ejecutivo|cama premium|cama suite|cama|ejecutivo|suite|premium|light|basica|smart|plus|full|economy|economica|standard|turista|flex';
  function tarifas(txt) {
    const ls = txt.split('\n'),
      out = [];
    let ult = null;
    for (const l of ls) {
      const m = [...bajo(l).matchAll(new RegExp(`\\b(${CLASES})\\b`, 'g'))].pop();
      if (m) ult = m[1];
      const p = precio(l);
      if (!p || p.total || !ult) continue;
      if (!out.some((x) => x.nota === ult)) out.push({ nota: ult.replace(/^./, (c) => c.toUpperCase()), precio: p.v, moneda: p.mon });
      ult = null;
    }
    return out.length > 1 ? out.sort((a, b) => a.precio - b.precio) : [];
  }
  // Número de reserva: solo si está rotulado como tal (o es un número de orden de LATAM), para no confundirlo con otra cosa
  function reserva(txt) {
    const o = txt.match(/\bLA\d{7}[A-Z]{4}\b/);
    if (o) return o[0];
    // las agencias dan dos códigos: el de check-in es el de la aerolínea
    const ci = plano(txt).match(
      /(?:c[oó]digo|localizador)\s+(?:de\s+|para\s+)?(?:el\s+)?(?:web\s+)?check.?in\s*:?\s*([A-Z0-9]{6})(?![A-Za-z0-9])/i,
    );
    if (ci && ci[1] === ci[1].toUpperCase()) return ci[1];
    const t = bajo(txt),
      R =
        /(?:(?:codigo|numero|nro\.?|n[°º.])\s*(?:de\s+)?(?:tu\s+|la\s+|su\s+)?(?:reserva(?:cion)?|confirmacion|orden)|localizador(?:\s+de\s+reserva)?|\bpnr\b|(?:booking|reservation|confirmation)\s+(?:reference|code|number)|record locator|\breserva\s*(?=[:#]))/g;
    const no =
      /^(VUELOS?|SALIDA|LLEGADA|NOMBRE|PASAJERO|FECHA|ORIGEN|ESTADO|DESTINO|EQUIPAJE|DETALLE|TICKET|TARIFA|ASIENTO|APELLIDO|TITULAR|RESERVA|COMPRA|IMPORTE|TOTAL|HORARIO|CODIGO|NUMERO|ONLINE|PAGADO|PAGADA|CONFIRMADA)$/;
    for (const m of t.matchAll(R)) {
      const r = plano(txt.slice(m.index + m[0].length, m.index + m[0].length + 80)),
        d = r.match(/^[\s:#°º.\-]*(?:es\s*:?\s*)?([A-Z0-9]{5,12})(?![A-Za-z0-9\/])/);
      if (d && !no.test(d[1]) && !EMPRESAS.some((e) => e[3] && new RegExp(`^(${e[3]})\\d{3,4}$`).test(d[1]))) return d[1];
      const x = [...r.matchAll(/(?<![A-Za-z0-9\/])(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{6}(?![A-Za-z0-9\/])/g)]
        .map((y) => y[0])
        .find((y) => !EMPRESAS.some((e) => e[3] && new RegExp(`^(${e[3]})\\d{3,4}$`).test(y)));
      if (x) return x;
    }
    return null;
  }
  const AGENCIAS = ['Almundo', 'Despegar', 'Avantrip', 'Turismocity', 'Booking', 'eDreams', 'Kiwi', 'Trip.com', 'Expedia'];
  function agencia(txt, cod) {
    const t = bajo(txt),
      n = AGENCIAS.find((a) => new RegExp('\\b' + a.toLowerCase().replace('.', '\\.') + '\\b').test(t));
    if (!n) return {};
    const m =
      t.match(new RegExp(`(?:codigo|numero|reserva|solicitud)\\s+(?:de\\s+)?${n.toLowerCase()}\\s*:?\\s*(\\d[\\d-]{5,})`)) ||
      t.match(/(?:n[°º.]*|nro\.?|numero|codigo)\s*(?:de\s+)?(?:reserva|solicitud)\s*:?\s*(\d[\d-]{6,})/);
    return { agNom: n, agCod: m && m[1] !== cod ? m[1].replace(/-$/, '') : '', agOjo: /requiere\s+atencion/.test(t) };
  }
  function interpretar(txt, ref, fijo) {
    txt = txt
      .replace(/\r/g, '')
      .replace(/\bF0(?=[ -]?\d{4}\b)/g, 'FO')
      .replace(/[–—]/g, '-');
    const t = bajo(txt);
    let emp = EMPRESAS.find((e) => new RegExp('\\b' + e[0].replace(/ /g, '\\s+') + '\\b').test(t)),
      vuelo = null;
    for (const e of EMPRESAS) {
      if (!e[3]) continue;
      const m = txt.match(new RegExp(`\\b(${e[3]})[ -]?(\\d{3,4})\\b`));
      if (m) {
        vuelo = m[1] + m[2];
        if (!emp || emp[2] !== 'avion') emp = e;
        break;
      }
    }
    if (!vuelo) {
      const m = txt.match(/\b[Vv]uelo\s*:?\s*(?:N[°º.]*\s*)?([A-Z][A-Z0-9]\s?\d{3,4})\b/);
      if (m) vuelo = m[1].replace(/\s/, '');
    }
    // sin el nombre de la empresa, para que "Vía Bariloche" no cuente como destino
    let limpio = txt;
    if (emp) {
      const i = t.indexOf(emp[0]);
      if (i >= 0) limpio = t.split(emp[0]).length > 1 ? quitar(txt, emp[0]) : txt;
    }
    const [origen, destino, escalas] = rutaEscalas(limpio, fijo),
      vs = vuelosDe(txt);
    const { checkin, fecha, llegadas, otras } = fechas(txt, ref),
      { sale, llega, esc } = horas(txt, escalas.length),
      tar = tarifas(txt);
    const pr = tar.length ? { v: tar[0].precio, mon: tar[0].moneda } : precio(txt);
    // día de llegada: el que diga la captura o, si llega "antes" de salir, el siguiente
    let fechaFin = null;
    if (fecha && llega) {
      const mas = (n) => {
        const d = new Date(fecha + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      fechaFin =
        llegadas.find((f) => f >= fecha && f <= mas(3)) ||
        (escalas.length && esc.length ? mas(saltos([sale, ...esc.flat(), llega])) : sale && llega <= sale ? mas(1) : fecha);
    }
    escalas.forEach((e, i) => {
      e.llega = esc[i]?.[0] || '';
      e.sale = esc[i]?.[1] || '';
    });
    let tipo = emp && emp[2];
    if (!tipo)
      tipo =
        vuelo || /\b(vuelo|aeropuerto|aerolinea|boarding|flight)\b/.test(t)
          ? 'avion'
          : /\b(butaca|semi ?cama|cama ejecutivo|micro|omnibus|terminal|plataforma|bus)\b/.test(t)
            ? 'bus'
            : /\b(ferry|buque)\b/.test(t)
              ? 'barco'
              : /\btren\b/.test(t)
                ? 'tren'
                : null;
    const serv = t.match(/\b(cama ejecutivo|cama suite|semi ?cama|coche cama)\b/);
    const notas = [vs.length > 1 ? 'Vuelos ' + vs.join(', ') : vuelo && 'Vuelo ' + vuelo, serv && !tar.length && serv[0]]
      .filter(Boolean)
      .join(' · ');
    const cod = (c) => (c && lugares(limpio).find((x) => x.c === c && x.cod && x.cod !== 'BUE')?.cod) || '';
    const cod0 = reserva(txt),
      ag = agencia(txt, cod0);
    return {
      codigo: ag.agCod && cod0 && cod0.replace(/\D/g, '') === ag.agCod.replace(/\D/g, '') && !/[A-Z]/.test(cod0) ? null : cod0,
      ...ag,
      checkin,
      tipo,
      origen,
      destino,
      aptO: cod(origen),
      aptD: cod(destino),
      escalas,
      fecha,
      hora: sale,
      fechaFin,
      horaFin: llega,
      tarifas: tar,
      empresa: emp ? emp[1] : null,
      precio: pr && pr.v,
      moneda: pr && pr.mon,
      porPersona: pr ? (pr.pp ? true : pr.total ? false : null) : null,
      notas,
      otras: otras.filter((f) => f > fecha && f !== fechaFin && !(fechaFin && f > fecha && f < fechaFin)),
    };
  }
  function quitar(txt, aguja) {
    let t = bajo(txt),
      i;
    while ((i = t.indexOf(aguja)) >= 0) {
      txt = txt.slice(0, i) + ' '.repeat(aguja.length) + txt.slice(i + aguja.length);
      t = bajo(txt);
    }
    return txt;
  }

  // Cambia el tamaño, pasa a grises e invierte si la captura es de modo oscuro
  async function preparar(file, escala) {
    const u = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = u;
      await im.decode();
      const k = Math.min(escala * Math.max(1, Math.min(2, 700 / im.naturalWidth)), Math.sqrt(7e6 / (im.naturalWidth * im.naturalHeight)));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k);
      c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(im, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height),
        a = d.data;
      let s = 0;
      for (let i = 0; i < a.length; i += 4) {
        const g = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
        a[i] = a[i + 1] = a[i + 2] = g;
        s += g;
      }
      if (s / (a.length / 4) < 110) for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 255 - a[i];
      x.putImageData(d, 0, 0);
      return c;
    } finally {
      URL.revokeObjectURL(u);
    }
  }
  let lib = null;
  const cargar = () =>
    lib ||
    (lib = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = ok;
      s.onerror = () => {
        lib = null;
        s.remove();
        mal(new Error('red'));
      };
      document.head.append(s);
    }));
  // Una sola lectura puede confundir un dígito (23:15 por 23:45): se lee tres veces, a distinto tamaño,
  // y para cada dato queda el valor que más se repite.
  // Rearma el texto fila por fila según dónde está cada palabra. Tesseract a veces lee por columnas
  // y en una captura con varios vuelos eso mezcla los horarios.
  function porFilas(data) {
    const ws = (data.words || [])
      .filter((w) => w.text.trim())
      .map((w) => ({ t: w.text, x: w.bbox.x0, y: (w.bbox.y0 + w.bbox.y1) / 2, a: w.bbox.y1 - w.bbox.y0 }));
    if (!ws.length) return data.text;
    const filas = [];
    for (const w of ws.sort((a, b) => a.y - b.y)) {
      const f = filas[filas.length - 1];
      if (f && Math.abs(w.y - f.y) <= 0.5 * Math.min(w.a, f.a)) {
        f.ws.push(w);
        f.y += (w.y - f.y) / f.ws.length;
        f.a = Math.max(f.a, w.a);
      } else filas.push({ y: w.y, a: w.a, ws: [w] });
    }
    return filas
      .map((f) =>
        f.ws
          .sort((a, b) => a.x - b.x)
          .map((w) => w.t)
          .join(' '),
      )
      .join('\n');
  }
  const LECTURAS = [
    [1.5, '11'],
    [2, '11'],
    [1.25, '3'],
  ]; // [escala, modo de página de Tesseract]
  function votar(rs) {
    const elegir = (f) => {
      const c = new Map();
      for (const r of rs) {
        const v = f(r);
        if (v == null) continue;
        const k = JSON.stringify(v);
        c.set(k, { v, n: (c.get(k)?.n || 0) + 1 });
      }
      return [...c.values()].sort((a, b) => b.n - a.n)[0]?.v ?? null;
    };
    const via = (r) => r.escalas.map((e) => e.ciudad),
      par = elegir((r) => (r.origen && r.destino ? [r.origen, r.destino, via(r)] : null)) || [
        elegir((r) => r.origen),
        elegir((r) => r.destino),
      ];
    // con escalas valen más las lecturas que captaron todos los horarios
    const comp = rs.filter((r) => r.escalas.length && r.escalas.every((e) => e.llega && e.sale));
    const hs = elegir((r) => (r.hora && r.horaFin && (!comp.length || comp.includes(r)) ? [r.hora, r.horaFin] : null)) || [
      elegir((r) => r.hora),
      null,
    ];
    const pr = elegir((r) =>
      r.tarifas.length > 1 ? { precio: r.precio, moneda: r.moneda, porPersona: r.porPersona, tarifas: r.tarifas } : null,
    ) ||
      elegir((r) => (r.precio != null ? { precio: r.precio, moneda: r.moneda, porPersona: r.porPersona, tarifas: r.tarifas } : null)) || {
        precio: null,
        moneda: null,
        porPersona: null,
        tarifas: [],
      };
    const fecha = elegir((r) => r.fecha);
    const mia = (r) => JSON.stringify([r.origen, r.destino, via(r)]) === JSON.stringify(par);
    const escalas =
      elegir((r) => (mia(r) && r.escalas.some((e) => e.llega) ? r.escalas : null)) || elegir((r) => (mia(r) ? r.escalas : null)) || [];
    return {
      codigo: elegir((r) => r.codigo),
      agNom: elegir((r) => r.agNom || null),
      agCod: elegir((r) => r.agCod || null),
      agOjo: !!elegir((r) => r.agOjo || null),
      checkin: elegir((r) => r.checkin),
      tipo: elegir((r) => r.tipo),
      origen: par[0],
      destino: par[1],
      aptO: elegir((r) => (r.origen === par[0] && r.aptO) || null) || '',
      aptD: elegir((r) => (r.destino === par[1] && r.aptD) || null) || '',
      escalas,
      fecha,
      hora: hs[0],
      horaFin: hs[1],
      fechaFin: elegir((r) => (r.fecha === fecha && r.hora === hs[0] && r.horaFin === hs[1] ? r.fechaFin : null)),
      empresa: elegir((r) => r.empresa),
      notas: elegir((r) => r.notas || null) || '',
      ...pr,
      otras: elegir((r) => (r.fecha === fecha ? r.otras : null)) || [],
    };
  }
  // PDF con texto: se rearma fila por fila, sin el encabezado ni el pie que agrega el navegador al imprimir
  let libPdf = null;
  const cargarPdf = () =>
    libPdf ||
    (libPdf = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js';
      s.onload = () => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
        ok();
      };
      s.onerror = () => {
        libPdf = null;
        s.remove();
        mal(new Error('red'));
      };
      document.head.append(s);
    }));
  async function textoPdf(file) {
    await cargarPdf();
    const d = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise,
      out = [];
    try {
      for (let i = 1; i <= Math.min(d.numPages, 8); i++) {
        const its = (await (await d.getPage(i)).getTextContent()).items
            .filter((x) => x.str.trim())
            .map((x) => ({ t: x.str, x: x.transform[4], y: x.transform[5] }))
            .sort((a, b) => b.y - a.y),
          f = [];
        for (const w of its) {
          const u = f[f.length - 1];
          if (u && Math.abs(u.y - w.y) <= 3) u.w.push(w);
          else f.push({ y: w.y, w: [w] });
        }
        out.push(
          ...f
            .map((l) =>
              l.w
                .sort((a, b) => a.x - b.x)
                .map((w) => w.t)
                .join(' '),
            )
            .filter((l) => !/^\s*https?:\/\/\S+\s+\d+\/\d+\s*$/.test(l) && !/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},\s*\d{1,2}:\d\d/.test(l)),
        );
      }
    } finally {
      d.destroy();
    }
    const tx = out.join('\n');
    if (tx.replace(/\s/g, '').length < 40) throw new Error('sin-texto');
    return tx;
  }
  async function leer(file, ref, avance, fijo) {
    if (file.type === 'application/pdf') {
      const r = interpretar(await textoPdf(file), ref, fijo);
      leer.ultimas = [r];
      return r;
    }
    await cargar();
    let n = 0;
    const w = await Tesseract.createWorker('spa', 1, {
      logger: (m) => m.status === 'recognizing text' && avance && avance(Math.round(((n + m.progress) / LECTURAS.length) * 100)),
    });
    try {
      const rs = [];
      for (const [escala, modo] of LECTURAS) {
        await w.setParameters({ tessedit_pageseg_mode: modo });
        rs.push(interpretar(porFilas((await w.recognize(await preparar(file, escala))).data), ref, fijo));
        n++;
      }
      leer.ultimas = rs; // para revisar en la consola qué vio cada lectura
      return votar(rs);
    } finally {
      await w.terminate();
    }
  }
  // Nombre único de una ciudad: "Santiago" y "Santiago de Chile" son la misma
  const canon = (n) => {
    const b = bajo(n || '')
        .split(',')[0]
        .trim(),
      e = NOMBRES.find((x) => x[0] === b);
    return e ? bajo(e[1]) : b;
  };
  return { leer, interpretar, canon, saltos };
})();

export { Pasaje };

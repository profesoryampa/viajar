/* Subte (metro) en las ciudades grandes del viaje: qué línea tomar, cuánto tarda y cuánto sale. Funciona sin internet.
   Estaciones: © OpenStreetMap (Santiago) y Wikidata (Lima). Cada una es «nombre;latitud;longitud», en diezmilésimas de grado sur y oeste. */
import { nV } from './calculos';
import { fDia, fHora } from './checkin';
import { geocode } from './clima';
import { misma } from './conexiones';
import { $, V, h, trip } from './estado';
import { fmt, iso } from './fechas';
import { enHoras } from './formularios';
import { Pasaje } from './pasaje';
import { A } from './registro';
import { ahoraEn } from './revisor';
import { Traslados } from './traslados';
import { sinT, situacion } from './uso';
import { lugarDe, nombresEn, puntoDe } from './visitas';

const Subte = (() => {
  const RED = {
    'santiago de chile': {
      nom: 'Santiago',
      mon: 'CLP',
      sis: {
        metro: {
          n: 'Metro',
          abre: [8, 6, 6, 6, 6, 6, 6.5],
          cierra: 23,
          // punta, valle y bajo; sábados, domingos y feriados, valle
          precio: (d) => {
            const m = d.getHours() + d.getMinutes() / 60;
            if (d.getDay() % 6 === 0) return 815;
            return (m >= 7 && m < 9) || (m >= 18 && m < 20) ? 895 : m < 7 || m >= 20.75 ? 735 : 815;
          },
        },
      },
      lineas: [
        {
          id: 'L1',
          s: 'metro',
          n: 'Línea 1',
          c: '#d52b1e',
          e: 'Los Dominicos;334079;705450|Hernando de Magallanes;334079;705558|Manquehue;334093;705693|Escuela Militar;334135;705827|Alcántara;334154;705900|El Golf;334166;705957|Tobalaba;334185;706021|Los Leones;334220;706086|Pedro de Valdivia;334255;706138|Manuel Montt;334285;706197|Salvador;334327;706261|Baquedano;334374;706341|Universidad Católica;334398;706399|Santa Lucía;334425;706448|Universidad de Chile;334439;706507|La Moneda;334449;706549|Los Héroes;334463;706610|República;334477;706671|Unión Latinoamericana;334493;706734|Estación Central;334508;706790|Universidad de Santiago;334528;706866|San Alberto Hurtado;334542;706923|Ecuador;334559;706997|Las Rejas;334575;707068|Pajaritos;334575;707154|Neptuno;334516;707227|San Pablo;334452;707231',
        },
        {
          id: 'L2',
          s: 'metro',
          n: 'Línea 2',
          c: '#b45309',
          e: "Vespucio Norte;333808;706463|Zapadores;333909;706425|Dorsal;333970;706428|Einstein;334059;706432|Cementerios;334140;706436|Cerro Blanco;334228;706451|Patronato;334297;706471|Puente Cal y Canto;334328;706530|Santa Ana;334381;706600|Los Héroes;334461;706605|Toesca;334535;706585|Parque O'Higgins;334617;706568|Rondizzoni;334697;706564|Franklin;334766;706495|El Llano;334826;706494|San Miguel;334887;706511|Lo Vial;334968;706530|Departamental;335024;706547|Ciudad del Niño;335095;706567|Lo Ovalle;335173;706588|El Parrón;335264;706614|La Cisterna;335384;706646|El Bosque;335466;706668|Observatorio;335603;706705|Copa Lo Martínez;335708;706734|Hospital El Pino;335829;706768",
        },
        {
          id: 'L3',
          s: 'metro',
          n: 'Línea 3',
          c: '#7c4a21',
          e: 'Fernando Castillo Velasco;334521;705581|Plaza Egaña;334535;705708|Villa Frei;334547;705815|Chile España;334549;705981|Ñuñoa;334541;706052|Monseñor Eyzaguirre;334532;706135|Irarrázaval;334550;706281|Matta;334583;706431|Parque Almagro;334514;706505|Universidad de Chile;334441;706517|Plaza de Armas;334374;706526|Puente Cal y Canto;334328;706532|Hospitales;334177;706564|Plaza Chacabuco;334068;706610|Conchalí;333979;706696|Vivaceta;333854;706796|Cardenal Caro;333733;706863|Los Libertadores;333654;706920|Ferrocarril;333655;707055|Lo Cruzat;333668;707198|Plaza Quilicura;333657;707289',
        },
        {
          id: 'L4',
          s: 'metro',
          n: 'Línea 4',
          c: '#1e40af',
          e: 'Tobalaba;334188;706009|Cristóbal Colón;334263;705910|Francisco Bilbao;334318;705847|Príncipe de Gales;334392;705732|Simón Bolívar;334462;705719|Plaza Egaña;334533;705708|Los Orientales;334626;705739|Grecia;334695;705765|Los Presidentes;334798;705787|Quilín;334880;705804|Las Torres;334989;705864|Macul;335092;705901|Vicuña Mackenna;335197;705962|Vicente Valdés;335264;705968|Rojas Magallanes;335361;705927|Trinidad;335463;705881|San José de la Estrella;335538;705866|Los Quillayes;335612;705853|Elisa Correa;335693;705838|Hospital Sótero del Río;335769;705823|Protectora de la Infancia;335896;705799|Las Mercedes;336014;705775|Plaza de Puente Alto;336095;705759',
        },
        {
          id: 'L4A',
          s: 'metro',
          n: 'Línea 4A',
          c: '#0369a1',
          e: 'Vicuña Mackenna;335198;705962|Santa Julia;335311;706056|La Granja;335411;706161|Santa Rosa;335424;706341|San Ramón;335412;706432|La Cisterna;335374;706641',
        },
        {
          id: 'L5',
          s: 'metro',
          n: 'Línea 5',
          c: '#15803d',
          e: 'Vicente Valdés;335264;705968|Bellavista de La Florida;335195;706000|Mirador;335133;706059|Pedrero;335079;706124|San Joaquín;334993;706158|Camino Agrícola;334918;706175|Carlos Valdovinos;334864;706192|Rodrigo de Araya;334778;706222|Ñuble;334675;706247|Irarrázaval;334530;706288|Santa Isabel;334471;706304|Parque Bustamante;334428;706319|Baquedano;334375;706332|Bellas Artes;334366;706441|Plaza de Armas;334373;706503|Santa Ana;334382;706596|Cumming;334391;706685|Quinta Normal;334404;706803|Gruta de Lourdes;334380;706910|Blanqueado;334413;707067|Lo Prado;334434;707168|San Pablo;334441;707224|Pudahuel;334448;707411|Barrancas;334530;707391|Laguna Sur;334622;707379|Las Parcelas;334753;707400|Monte Tabor;334823;707455|Del Sol;334902;707531|Santiago Bueras;334962;707575|Plaza de Maipú;335099;707573',
        },
        {
          id: 'L6',
          s: 'metro',
          n: 'Línea 6',
          c: '#86198f',
          e: 'Cerrillos;334835;706956|Lo Valledor;334784;706809|Presidente Pedro Aguirre Cerda;334787;706648|Franklin;334767;706494|Bío Bío;334766;706422|Ñuble;334675;706251|Estadio Nacional;334630;706063|Ñuñoa;334543;706049|Inés de Suárez;334387;706073|Los Leones;334208;706081',
        },
      ],
      aero: {
        lat: -33.3892,
        lon: -70.79,
        est: 'Pajaritos',
        s: 'metro',
        bus: 'bus Centropuerto o Turbus',
        min: 35,
        costo: 2500,
        nota: 'El Metro no llega al aeropuerto: en Pajaritos (Línea 1) se toma el bus, que se paga aparte. Es más barato el recorrido 555 de Red, con otro bus gratuito al final.',
      },
      pago: 'Tarjeta bancaria Visa o Mastercard sin contacto, o el celular, directo en el molinete: sale lo mismo que con la Bip! y no hay que comprar nada. Los buses no la aceptan: para combinar con bus hace falta la tarjeta Bip!',
      precioTx:
        'CLP 895 en hora punta (lunes a viernes de 7 a 9 y de 18 a 20), CLP 815 el resto del día y los fines de semana, y CLP 735 bien temprano o a la noche.',
      horaTx: 'Lunes a viernes de 6 a 23, sábados desde las 6:30 y domingos desde las 8, aproximadamente.',
      ojo: 'Eviten la hora punta si van con mochilas: los trenes van llenos. Mochila adelante y celular guardado.',
      lug: [
        ['Plaza de Armas y centro histórico', 'Plaza de Armas'],
        ['Palacio de La Moneda', 'La Moneda'],
        ['Mercado Central', 'Puente Cal y Canto'],
        ['Cerro Santa Lucía', 'Santa Lucía'],
        ['Barrio Lastarria', 'Universidad Católica'],
        ['Barrio Bellavista y Cerro San Cristóbal', 'Baquedano'],
        ['Costanera Center (mirador)', 'Tobalaba'],
        ['Museo de la Memoria', 'Quinta Normal'],
        ['Terminal Sur y Terminal Alameda', 'Universidad de Santiago'],
        ['Terminal San Borja', 'Estación Central'],
      ],
      fte: 'tarifas de 2026',
    },
    lima: {
      nom: 'Lima',
      mon: 'PEN',
      sis: {
        metro: { n: 'Metro', abre: [6, 6, 6, 6, 6, 6, 6], cierra: 22, precio: () => 1.5 },
        metropolitano: { n: 'Metropolitano', abre: [6, 6, 6, 6, 6, 6, 6], cierra: 22, precio: () => 3.5 },
      },
      lineas: [
        {
          id: 'L1',
          s: 'metro',
          n: 'Línea 1',
          c: '#15803d',
          e: 'Bayóvar;119598;769875|Santa Rosa;119683;769935|San Martín;119746;769998|San Carlos;119848;770067|Los Postes;119973;770097|Los Jardines;120061;770059|Pirámide del Sol;120181;770028|Caja de Agua;120276;770112|Presbítero Maestro;120418;770117|El Ángel;120459;770099|Miguel Grau;120542;770128|Gamarra;120651;770123|Nicolás Arriola;120752;770110|La Cultura;120872;770039|San Borja;121010;770017|Angamos;121109;770003|Cabitos;121274;770005|Ayacucho;121347;769970|Jorge Chávez;121425;769911|Atocongo;121513;769797|San Juan;121564;769658|María Auxiliadora;121611;769564|Villa María;121693;769505|Pumacahua;121817;769470|Parque Industrial;121966;769396|Villa El Salvador;122073;769335',
        },
        {
          id: 'M',
          s: 'metropolitano',
          n: 'Metropolitano',
          c: '#1e40af',
          e: 'Naranjal;119818;770588|Izaguirre;119898;770571|Pacífico;119949;770560|Independencia;119985;770552|Los Jazmines;120020;770548|Tomás Valle;120066;770540|El Milagro;120118;770528|Honorio Delgado;120173;770516|UNI;120242;770489|Parque del Trabajo;120293;770443|Caquetá;120367;770436|Ramón Castilla;120441;770414|Tacna;120465;770373|Jirón de la Unión;120493;770328|Colmena;120522;770328|Estación Central;120577;770359|Estadio Nacional;120689;770320|México;120768;770289|Canadá;120830;770263|Javier Prado;120898;770232|Canaval y Moreyra;120970;770251|Aramburú;121036;770274|Domingo Orué;121085;770264|Angamos;121128;770260|Ricardo Palma;121187;770260|Benavides;121245;770244|28 de Julio;121296;770228|Plaza de Flores;121357;770187|Balta;121410;770178|Bulevar;121487;770201|Estadio Unión;121528;770197|Escuela Militar;121595;770190|Fernando Terán;121683;770188|Rosario de Villa;121731;770151|Terminal Matellini;121793;770099',
        },
        {
          id: 'M',
          s: 'metropolitano',
          n: 'Metropolitano',
          c: '#1e40af',
          e: 'Ramón Castilla;120441;770414|2 de Mayo;120464;770428|Quilca-El Peruano;120518;770423|España;120572;770418|Estación Central;120577;770359',
        },
      ],
      aero: {
        lat: -12.0194,
        lon: -77.1194,
        est: 'Tomás Valle',
        s: 'metropolitano',
        bus: 'bus AeroDirecto, ruta Terminal Norte',
        min: 45,
        costo: 5,
        nota: 'Se bajan en Tomás Valle y caminan hasta la terminal Plaza Norte, de donde sale el AeroDirecto al aeropuerto. Desde el centro también sale el AeroDirecto Centro (plaza San Martín).',
      },
      pago: 'Cada sistema usa su tarjeta recargable, que se compra en las estaciones: el Metro la suya (S/ 5) y el Metropolitano otra. Lleven efectivo en soles para cargarlas.',
      precioTx: 'Metro Línea 1: S/ 1,50 por viaje. Metropolitano: hasta S/ 3,50.',
      horaTx: 'De 6 a 22, aproximadamente. Los domingos hay menos frecuencia.',
      ojo: 'El Metro de Lima no pasa por Miraflores, Barranco ni el centro histórico. Para eso sirve el Metropolitano: buses rápidos con carril propio y estaciones, como un subte en la calle. Entre 7 y 9 y entre 18 y 20 va muy lleno.',
      lug: [
        ['Centro histórico (Plaza Mayor)', 'Jirón de la Unión'],
        ['Miraflores: Parque Kennedy', 'Ricardo Palma'],
        ['Miraflores: Larcomar', '28 de Julio'],
        ['Barranco: Puente de los Suspiros', 'Bulevar'],
        ['San Isidro', 'Canaval y Moreyra'],
        ['Circuito Mágico del Agua', 'Estadio Nacional'],
        ['Terminal Plaza Norte', 'Tomás Valle'],
        ['Gran Teatro Nacional y Museo de la Nación', 'La Cultura'],
      ],
      fte: 'tarifas de 2026',
    },
  };
  const km = (a, b) => {
    const r = Math.PI / 180,
      x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r),
      y = (b.lat - a.lat) * r;
    return 6371 * Math.hypot(x, y);
  };
  const A_PIE = 1.5,
    pie = (d) => Math.max(1, Math.round(d * 17)); // calles, no línea recta
  const de = (n) => {
    const r = RED[Pasaje.canon(n)];
    if (r && !r.nodos) {
      r.nodos = [];
      r.lineas.forEach((l, li) =>
        l.e.split('|').forEach((x, i, v) => {
          const [no, la, lo] = x.split(';');
          r.nodos.push({ n: no, lat: -la / 1e4, lon: -lo / 1e4, l, li, i, fin: i === v.length - 1 });
        }),
      );
    }
    return r || null;
  };
  // Camino más corto en minutos entre un grupo de estaciones de partida y otro de llegada
  function camino(r, ini, fin) {
    const N = r.nodos,
      d = N.map(() => 1e9),
      ant = N.map(() => -1),
      ok = N.map(() => false);
    ini.forEach(([k, m]) => {
      d[k] = m;
    });
    for (;;) {
      let k = -1;
      for (let j = 0; j < N.length; j++) if (!ok[j] && d[j] < 1e9 && (k < 0 || d[j] < d[k])) k = j;
      if (k < 0) break;
      ok[k] = true;
      const a = N[k];
      N.forEach((b, j) => {
        if (ok[j] || b.l.s !== a.l.s) return;
        const c = b.li === a.li && Math.abs(b.i - a.i) === 1 ? km(a, b) * 1.45 + 0.6 : b.li !== a.li && b.n === a.n ? 5 : 0;
        if (c && d[k] + c < d[j]) {
          d[j] = d[k] + c;
          ant[j] = k;
        }
      });
    }
    let best = null;
    fin.forEach(([k, m]) => {
      if (d[k] < 1e9 && (!best || d[k] + m < best.t)) best = { k, t: d[k] + m };
    });
    if (!best) return null;
    const p = [];
    for (let k = best.k; k >= 0; k = ant[k]) p.unshift(k);
    return { p: p.map((k) => N[k]), t: best.t };
  }
  const cerca = (r, x, s) =>
    r.nodos
      .map((e, k) => [k, km(e, x), e])
      .filter(([k, d, e]) => d <= A_PIE && (!s || e.l.s === s))
      .map(([k, d]) => [k, pie(d)]);
  function viaje(n, A, B, cuando = ahoraEn(n)) {
    const r = de(n);
    if (!r) return null;
    const ae = r.aero,
      esA = km(A, ae) < 2.5,
      esB = km(B, ae) < 2.5;
    if (esA && esB) return null;
    const enEst = () => r.nodos.flatMap((e, k) => (e.n === ae.est && e.l.s === ae.s ? [[k, 3]] : []));
    if (!esA && !esB && km(A, B) < 1) return { pie: pie(km(A, B)) };
    let ini = esA ? enEst() : cerca(r, A),
      fin = esB ? enEst() : cerca(r, B);
    const c = ini.length && fin.length && camino(r, ini, fin);
    if (!c) return { no: !ini.length && !esA ? 'desde' : !fin.length && !esB ? 'hasta' : 'red', r };
    const tr = [];
    c.p.forEach((e, i) => {
      const u = tr[tr.length - 1];
      if (u && u.l.id === e.l.id) {
        if (i && c.p[i - 1].n !== e.n) u.para++;
        u.a = e;
      } else tr.push({ l: e.l, de: e, a: e, para: 0 });
    });
    const T = tr.filter((x) => x.para);
    if (!T.length) return esA || esB ? null : { pie: pie(km(A, B)) };
    T.forEach((x) => {
      const v = x.l.e.split('|'),
        i = v.findIndex((s) => s.startsWith(x.de.n + ';')),
        j = v.findIndex((s) => s.startsWith(x.a.n + ';'));
      x.dir = i < 0 || j < 0 ? '' : (j > i ? v[v.length - 1] : v[0]).split(';')[0];
    });
    const s = r.sis[T[0].l.s],
      bus = esA || esB ? ae : null,
      a0 = c.p[0],
      z = c.p[c.p.length - 1],
      min = Math.round(c.t + 4 + (bus ? bus.min : 0)),
      hh = cuando.getHours() + cuando.getMinutes() / 60,
      ab = s.abre[cuando.getDay()];
    return {
      r,
      T,
      bus,
      ida: esB,
      camA: esA ? 0 : pie(km(A, a0)),
      camB: esB ? 0 : pie(km(B, z)),
      min,
      costo: s.precio(cuando) + (bus ? bus.costo : 0),
      mon: r.mon,
      cerrado: hh < ab || hh + min / 60 > s.cierra,
      punta: cuando.getDay() % 6 !== 0 && ((hh >= 7 && hh < 9) || (hh >= 18 && hh < 20)),
      sis: s,
    };
  }
  // Lo que se escribe: un lugar conocido, una estación o una dirección
  function punto(n, tx) {
    const r = de(n),
      b = sinT(tx),
      x = r.lug.find((l) => sinT(l[0]) === b),
      es = x ? x[1] : tx.replace(/ \((Metro|Metropolitano)\)$/, ''),
      s = /\(Metropolitano\)$/.test(tx) ? 'metropolitano' : /\(Metro\)$/.test(tx) ? 'metro' : '';
    if (/^aeropuerto/.test(b)) return { lat: r.aero.lat, lon: r.aero.lon, txt: tx };
    const e = r.nodos.find(
      (e) => sinT(e.n) === sinT(es) && (!s || e.l.s === s) && (!x || e.l.s === 'metropolitano' || r.nom !== 'Lima' || e.n === 'La Cultura'),
    );
    return e ? { lat: e.lat, lon: e.lon, txt: tx } : null;
  }
  return { de, viaje, punto };
})();

const linBadge = (l) => `<span class="lin" style="background:${l.c}">${l.id === 'M' ? 'Metropolitano' : l.id}</span>`;
function pasosSubte(v) {
  const bus = v.bus && `<li>🚌 ${v.bus.bus[0].toUpperCase() + v.bus.bus.slice(1)}, unos ${v.bus.min} min</li>`;
  return `<ol class="pasos">${v.bus && !v.ida ? bus : ''}${v.camA ? `<li>🚶 ${v.camA} min a pie hasta <b>${h(v.T[0].de.n)}</b></li>` : ''}${v.T.map((x, i) => `<li>${i ? 'Combinan con ' : ''}${linBadge(x.l)} de <b>${h(x.de.n)}</b> a <b>${h(x.a.n)}</b> <span class="mute small">${x.para} ${x.para === 1 ? 'estación' : 'estaciones'}${x.dir ? `, dirección ${h(x.dir)}` : ''}</span></li>`).join('')}${v.bus && v.ida ? bus : ''}${v.camB ? `<li>🚶 ${v.camB} min a pie</li>` : ''}</ol>`;
}
const avisoSubte = (v) =>
  `${v.cerrado ? `<div class="neg"><b>¡Ojo!</b> A esa hora el ${v.sis.n} puede estar cerrado: vayan en Uber.</div>` : v.punta ? '<div class="small mute">Es hora punta: va lleno, y con equipaje cuesta más.</div>' : ''}`;
// El viaje en subte hasta el aeropuerto o la terminal, con su propia hora de salida
function subteDe(it, p) {
  if (!p || p.pegado || !Subte.de(it.origen)) return null;
  const v0 = Subte.viaje(it.origen, p.desde, p.est, p.salir || undefined);
  if (!v0 || !v0.T) return null;
  const sal = p.salir && new Date(+p.salir + (p.min - Math.ceil(v0.min * 1.15)) * 6e4);
  if (sal) sal.setMinutes(Math.floor(sal.getMinutes() / 5) * 5);
  return { sal, v: sal ? Subte.viaje(it.origen, p.desde, p.est, sal) : v0 };
}
// En la tarjeta de «cómo llegar» al aeropuerto o la terminal
function subteTras(t, it, p) {
  const x = subteDe(it, p);
  if (!x) return '';
  const { sal, v } = x,
    n = nV(t),
    tot = v.costo * n,
    aho = p.costo - tot;
  return `<div class="subte"><div>🚇 <b>En ${v.sis.n === 'Metro' ? 'subte' : 'Metropolitano'}${v.bus ? ' y bus' : ''}</b> · unos <b>${enHoras(v.min)}</b> · <b>${fmt(tot, v.mon)}</b>${n > 1 ? ` los ${n}` : ''}${aho > 0 ? ` <span class="pos small">ahorran cerca de ${fmt(aho, v.mon)}</span>` : ''}</div>
    ${pasosSubte(v)}${sal ? `<div>⏰ Salgan a más tardar <b>${iso(new Date(sal.getFullYear(), sal.getMonth(), sal.getDate(), 12)) !== it.fecha ? 'el ' + fDia(sal) + ' ' : ''}a las ${fHora(sal)}</b></div>` : ''}${avisoSubte(v)}${v.bus ? `<div class="small mute">${v.bus.nota}</div>` : ''}
    ${t.items.some((x) => x.de === it.id) ? '' : `<button data-a="trasSumar" data-id="${it.id}" data-o="subte">🚇 Vamos así: sumar al presupuesto</button>`}</div>`;
}
// En la ficha de la ciudad
function subteCiudad(t, c) {
  const r = Subte.de(c);
  if (!r) return '';
  const dir = t.items.filter((x) => x.clase === 'hospedaje' && x.direccion && misma(x.ciudad, c)).map((x) => x.direccion),
    vs = new Set();
  const est = r.nodos
    .map((e) => (r.nom === 'Lima' ? `${e.n} (${r.sis[e.l.s].n})` : e.n))
    .filter((x) => !vs.has(x) && vs.add(x))
    .sort((a, b) => a.localeCompare(b, 'es'));
  return `<div class="card" data-bl="subte"><h3>🚇 En subte por ${r.nom}</h3>
    <div class="small mute" style="margin-bottom:8px">Elijan un lugar, una estación o escriban una dirección. Con lugares y estaciones funciona sin internet.</div>
    <div class="f2"><div><label for="suDe">Desde</label><input id="suDe" list="suL" autocomplete="off" value="${h(dir[0] || '')}" placeholder="Ej. ${h(r.lug[0][0])}"></div><div><label for="suA">Hasta</label><input id="suA" list="suL" autocomplete="off" placeholder="Ej. Aeropuerto"></div></div>
    <datalist id="suL">${['Aeropuerto', ...nombresEn(t, c), ...dir, ...r.lug.map((l) => l[0]), ...est].map((x) => `<option value="${h(x)}"></option>`).join('')}</datalist>
    <div class="row" style="margin-top:8px"><button class="primary" data-a="subteIr">Ver cómo ir</button><button data-a="subteDar">⇅ Al revés</button></div><div id="suOut" role="status"></div>
    <details style="margin-top:12px"><summary>Cómo se paga, precios y horarios</summary><p><b>Pago:</b> ${r.pago}</p><p><b>Precio:</b> ${r.precioTx}</p><p><b>Horario:</b> ${r.horaTx}</p><p><b>Aeropuerto:</b> ${r.aero.nota}</p></details>
    <p class="small" style="margin:8px 0 0">${r.ojo}</p>
    <details><summary>Qué hay cerca de cada estación</summary><table>${r.lug.map((l) => `<tr><td>${h(l[0])}</td><td><b>${h(l[1])}</b></td></tr>`).join('')}</table></details>
    <div class="small mute">Datos orientativos, ${r.fte}: confirmen al llegar.</div></div>`;
}
const A_SUBTE = {
  subteDar() {
    const a = $('#suDe'),
      b = $('#suA');
    [a.value, b.value] = [b.value, a.value];
    if (a.value && b.value) A.subteIr();
    return false;
  },
  subteIr() {
    const c = V.city,
      o = $('#suOut'),
      x = $('#suDe').value.trim(),
      y = $('#suA').value.trim();
    if (!x || !y) {
      o.innerHTML = '<p class="neg">Completen desde y hasta.</p>';
      return false;
    }
    o.innerHTML = '<p class="mute">Buscando…</p>';
    (async () => {
      const p = async (tx) => {
        const v = lugarDe(trip(), c, tx);
        if (v && v.pos) return puntoDe(v);
        const q = Subte.punto(c, tx);
        if (q) return q;
        const g = await geocode(Pasaje.canon(c)),
          hs = trip().items.find((i) => i.clase === 'hospedaje' && i.direccionPos && i.direccion === tx && misma(i.ciudad, c)),
          l = g && (await (hs ? Traslados.donde(hs, 'direccion', g) : Traslados.lugar(tx, g)));
        return l ? { ...l, txt: tx, aprox: !hs } : null;
      };
      let a, b;
      try {
        a = await p(x);
        b = await p(y);
      } catch {
        if (o.isConnected)
          o.innerHTML = '<p class="neg">Sin conexión para buscar esa dirección: elijan un lugar o una estación de la lista.</p>';
        return;
      }
      if (!o.isConnected) return;
      if (!a || !b) {
        o.innerHTML = `<p class="neg">No encontré «${h(a ? y : x)}». Prueben con calle y número, o elijan una estación.</p>`;
        return;
      }
      // antes de viajar, la hora de este momento no dice nada: se calcula para una mañana hábil
      const v = Subte.viaje(c, a, b, situacion(trip()).etapa === 'durante' ? undefined : new Date(2027, 0, 13, 11)),
        n = nV(trip()),
        maps = `<a class="small" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lon}&destination=${b.lat},${b.lon}&travelmode=transit">Ver en Google Maps ↗</a>`;
      o.innerHTML =
        !v || v.no
          ? `<p>${v && v.no === 'red' ? 'No hay una combinación directa entre esos dos lugares.' : v ? `No hay estación cerca de ${h(v.no === 'desde' ? x : y)}.` : 'Es el mismo lugar.'} Miren otras formas: ${maps}</p>`
          : v.pie
            ? `<p>🚶 Queda cerca: son unos <b>${v.pie} min a pie</b>. ${maps}</p>`
            : `<div class="subte"><div>Unos <b>${enHoras(v.min)}</b> · <b>${fmt(v.costo * n, v.mon)}</b>${n > 1 ? ` los ${n}` : ''}</div>${pasosSubte(v)}${avisoSubte(v).replace('A esa hora', 'A esta hora')}${a.aprox || b.aprox ? '<div class="small mute">El mapa puede ubicar la calle pero no la altura exacta: confirmen la estación en Google Maps.</div>' : ''}${maps}</div>`;
    })();
    return false;
  },
};

export { A_SUBTE, Subte, avisoSubte, pasosSubte, subteCiudad, subteDe, subteTras };

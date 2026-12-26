/* Lo que se le pide a la IA y el control de lo que contesta. El recorrido ya viene calculado (micros.js):
   la IA solo lo cuenta con otras palabras, y si nombra una línea, parada u hora que no está, la respuesta se descarta.
   No depende de la pantalla ni de la conexión: lo usan /api/asistente y las pruebas. */
import { comoPagar } from './micros.js';

const SISTEMA = `Explicás cómo moverse en transporte público por Santiago de Chile a personas argentinas que no conocen la ciudad y van leyendo desde el celular, en la calle.

Te paso un recorrido ya calculado con los datos oficiales. Tu tarea es contarlo más claro, no cambiarlo:
- Usá solamente los datos que te paso. No agregues ni reemplaces líneas, paradas, salidas, calles, horarios ni precios, y no des como seguro nada que no esté ahí. Si algo conviene confirmarlo, decí a quién preguntarle.
- «pasos» lleva un texto por cada paso del recorrido, en el mismo orden y la misma cantidad. Cada uno, de dos a cuatro oraciones cortas: qué cartel o dirección buscar para no tomarlo al revés, cómo darse cuenta de que hay que bajar (la parada anterior, cuántas son) y qué hacer si se pasaron.
- En los buses de Santiago hay que hacerle seña al chofer para que pare y tocar el timbre antes de bajar.
- «pago»: cómo pagar todo el recorrido, en una o dos oraciones.
- «vuelta»: cómo volver y hasta qué hora conviene salir de allá. Si no hay datos de la vuelta, decilo.
- «consejos»: de uno a tres, útiles para este recorrido en particular (combinaciones, hora, cuidado de las cosas). Nada genérico.

Escribí en español rioplatense, tratando de «ustedes», en texto simple, sin títulos, asteriscos ni emojis. Las horas van como 17:05. A las líneas de metro decíles «Línea 1» y a los buses «bus B33».`;

const texto = { type: 'string' };
const ESQUEMA = {
  type: 'object',
  properties: { pasos: { type: 'array', items: texto }, pago: texto, vuelta: texto, consejos: { type: 'array', items: texto } },
  required: ['pasos', 'pago', 'vuelta', 'consejos'],
  additionalProperties: false,
};

const pasoTx = (p) => ({
  caminar_antes: p.mismaEst
    ? 'combinación dentro de la misma estación, sin salir a la calle'
    : `${Math.round(p.pieMin)} min a pie (${p.pieM} m)`,
  medio: p.medio,
  linea: p.linea,
  direccion_del_cartel: p.direccion,
  ...(p.tambien.length ? { mismo_anden_tambien_sirven_los_que_van_a: p.tambien } : {}),
  ...(p.otras.length ? { en_la_misma_parada_tambien_sirven: p.otras } : {}),
  subir_en: p.sube.n + (p.sube.cod ? ` (parada ${p.sube.cod})` : ''),
  pasa_cada_min: Math.max(1, Math.round(p.cada)),
  hora_aproximada: p.pasa,
  bajar_en: p.baja.n + (p.baja.cod ? ` (parada ${p.baja.cod})` : ''),
  paradas_hasta_bajar: p.varia ? `unas ${p.paradas}: algunos trenes saltean estaciones` : p.paradas,
  minutos: Math.round(p.min),
  ...(p.anterior ? { parada_anterior_a_bajar: p.anterior } : {}),
  ...(p.siguiente ? { si_llegan_a_esta_se_pasaron: p.siguiente } : { es_el_final_del_recorrido: true }),
  ...(p.salida ? { salida_a_la_calle: p.salida } : {}),
});
const viajeTx = (v) => ({
  salen: v.sale,
  llegan_cerca_de: v.llega,
  pasos: v.pasos.map(pasoTx),
  caminar_al_final: `${Math.round(v.pieFin)} min (${v.pieFinM} m)`,
  no_salir_despues_de: v.justo ? 'ya van con lo justo: son los últimos servicios' : v.limite,
});
/** El mensaje para la IA. `ida` y `vuelta` salen de `armar`; `vuelta` puede faltar. */
const pedido = ({ de, a, personas, ida, vuelta }) =>
  JSON.stringify(
    {
      desde: de,
      hasta: a,
      fecha: ida.cuando.slice(0, 10),
      personas,
      ida: viajeTx(ida),
      pago: {
        pesos_chilenos_por_persona: ida.costo,
        como: comoPagar(ida),
      },
      vuelta: vuelta ? viajeTx(vuelta) : 'sin datos',
    },
    null,
    1,
  );

const limpio = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[*_#]+/g, '')
        .trim()
        .slice(0, max)
    : '';
/** La respuesta lista para mostrar, o null si no corresponde al recorrido. */
function revisar(r, { ida, vuelta }) {
  if (!r || !Array.isArray(r.pasos) || r.pasos.length !== ida.pasos.length || !Array.isArray(r.consejos)) return null;
  const g = {
    pasos: r.pasos.map((x) => limpio(x, 900)),
    pago: limpio(r.pago, 600),
    vuelta: limpio(r.vuelta, 900),
    consejos: r.consejos
      .slice(0, 3)
      .map((x) => limpio(x, 400))
      .filter(Boolean),
  };
  if (g.pasos.some((x) => !x) || !g.pago || !g.vuelta) return null;
  const vs = [ida, vuelta].filter(Boolean),
    ps = vs.flatMap((v) => v.pasos),
    lineas = new Set(ps.flatMap((p) => [p.linea, ...p.otras]).map((x) => x.toUpperCase())),
    paradas = new Set(ps.flatMap((p) => [p.sube.cod, p.baja.cod])),
    horas = new Set(vs.flatMap((v) => [v.sale, v.llega, v.limite, ...v.pasos.map((p) => p.pasa)])),
    salidas = new Set(ps.map((p) => (/\(salida ([A-Z]\d?)\)/.exec(p.salida || '') || [])[1]));
  const tx = [...g.pasos, g.pago, g.vuelta, ...g.consejos].join('\n'),
    todas = (re, ok) => [...tx.matchAll(re)].every((m) => ok(m[1]));
  const bien =
    todas(/\bl[ií]neas?\s+(\d+a?)\b/gi, (x) => lineas.has('L' + x.toUpperCase())) &&
    todas(/\b(?:bus|micro|colectivo|recorrido)\s+([a-z]?\d+[a-z]?)\b/gi, (x) => lineas.has(x.toUpperCase())) &&
    todas(/\b([A-J]\d{2}[a-z]?|L\d[aA]?)\b/g, (x) => lineas.has(x.toUpperCase())) &&
    todas(/\b(P[A-J]\d{1,5})\b/g, (x) => paradas.has(x)) &&
    todas(/\b(\d{1,2}:\d{2})\b/g, (x) => horas.has(x.padStart(5, '0'))) &&
    todas(/\b[Ss]alida ([A-Z]\d?)\b/g, (x) => salidas.has(x));
  return bien ? g : null;
}

export { ESQUEMA, SISTEMA, pedido, revisar };

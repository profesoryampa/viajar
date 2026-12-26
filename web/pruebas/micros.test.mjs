// Recorridos de metro y bus en Santiago con los datos oficiales, y el control de lo que escribe la IA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCHIVO, BARRIOS, LUGARES, abrir, armar, calcular, punto, vigente } from '../lib/viajar/micros.js';
import { pedido, revisar } from '../lib/viajar/explicar.js';

const R = abrir(JSON.parse(readFileSync(new URL('../public' + ARCHIVO, import.meta.url), 'utf8')));
const ir = (a, b, cuando) => {
  const [A, B] = [a, b].map((x) => (typeof x === 'string' ? punto(R, x) : x)),
    r = calcular(R, A, B, cuando);
  return { ...r, v: r.viajes.map((s) => armar(R, s)) };
};
const lineas = (v) => v.pasos.map((p) => p.linea);
const outlet = 'Arauco Premium Outlet Buenaventura';

test('los datos cubren todo el viaje', () => {
  assert.ok(vigente(R, '2027-01-11T10:00') && vigente(R, '2027-01-27T10:00'));
  assert.ok(!vigente(R, '2027-03-01T10:00'));
});
test('se encuentran los lugares y barrios de la lista', () => {
  for (const x of [...LUGARES.map((l) => l[0]), ...Object.keys(BARRIOS), 'metro Tobalaba', 'PB1013']) assert.ok(punto(R, x), x);
  assert.equal(punto(R, 'calle inventada 123'), null);
});
test('de Providencia al outlet: Línea 1, Línea 3 y un bus, como Google Maps', () => {
  const { v } = ir('Providencia', outlet, '2027-01-12T10:00'),
    [a, b, c] = v[0].pasos;
  assert.deepEqual(lineas(v[0]).slice(0, 2), ['L1', 'L3']);
  assert.ok(['B07', 'B12', 'B33', 'B37'].includes(c.linea), c.linea);
  assert.equal(a.direccion, 'San Pablo');
  assert.equal(a.baja.n, 'Universidad de Chile');
  assert.equal(a.paradas, 6);
  assert.equal(b.direccion, 'Plaza Quilicura');
  assert.ok(v[0].min >= 50 && v[0].min <= 85, String(v[0].min));
  assert.equal(v[0].costo, 815);
  assert.ok(v[0].combina);
  assert.equal(v.length, 2);
});
test('la vuelta va en sentido contrario y tiene hora límite', () => {
  const { v } = ir(outlet, 'Providencia', '2027-01-12T17:00');
  assert.equal(v[0].pasos.at(-1).linea, 'L1');
  assert.equal(v[0].pasos.at(-1).direccion, 'Los Dominicos');
  assert.match(v[0].limite, /^2[12]:\d\d$/);
});
test('precios: punta, valle y bajo', () => {
  const p = (h) => ir('Los Dominicos', 'Universidad de Chile', h).v[0].costo;
  assert.equal(p('2027-01-12T08:00'), 895);
  assert.equal(p('2027-01-12T11:00'), 815);
  assert.equal(p('2027-01-12T21:00'), 735);
  assert.equal(p('2027-01-16T08:00'), 815); // sábado
});
test('desde el aeropuerto: bus gratuito, 555 y metro', () => {
  const { v } = ir('Aeropuerto', 'Providencia', '2027-01-11T17:00');
  assert.deepEqual(lineas(v[0]), ['BA', '555', 'L1']);
  assert.equal(v[0].costo, 815);
});
test('de madrugada no manda al metro', () => {
  const { v } = ir('Providencia', 'Quilicura', '2027-01-13T02:00');
  assert.ok(v.length);
  v.forEach((x) => x.pasos.forEach((p) => assert.equal(p.medio, 'bus')));
});
test('cerca va a pie, y donde no hay paradas lo dice', () => {
  assert.ok(ir('metro Los Leones', 'Costanera Center', '2027-01-12T10:00').pie <= 12);
  assert.equal(ir('Providencia', { lat: -33.35, lon: -70.25 }, '2027-01-12T10:00').no, 'hasta');
});
test('un recorrido alterado no se acepta', () => {
  const s = ir('Providencia', outlet, '2027-01-12T10:00').viajes[0];
  for (const mal of [
    { l: [] },
    { l: [[1e6, 0, 1]] },
    { l: [[s.l[0][0], 5, 2], ...s.l.slice(1)] },
    { l: 'x' },
    { pie: [1] },
    { b: null },
    { cuando: 'ayer' },
    { cuando: undefined },
  ])
    assert.throws(() => armar(R, { ...s, ...mal }), JSON.stringify(mal));
});
test('cien viajes al azar se arman sin errores y con tiempos coherentes', () => {
  let n = 7;
  const azar = () => (n = (n * 16807) % 2147483647) / 2147483647,
    pto = () => ({ lat: -33.38 - azar() * 0.17, lon: -70.55 - azar() * 0.2 });
  for (let i = 0; i < 100; i++) {
    const cuando = `2027-01-${10 + Math.floor(azar() * 9)}T${String(Math.floor(azar() * 24)).padStart(2, '0')}:15`,
      { v } = ir(pto(), pto(), cuando);
    for (const x of v) {
      assert.ok(x.min > 0 && x.min < 330, `${cuando}: ${x.min}`);
      assert.ok(x.costo >= 735 && x.costo <= 895 * 4, String(x.costo));
      x.pasos.forEach((p) => assert.ok(p.min >= 0 && p.espera >= 0 && p.paradas > 0 && Number.isFinite(p.ultimo) && p.direccion));
    }
  }
});

test('la IA recibe el recorrido y no puede inventar líneas, paradas ni horas', () => {
  const ida = ir('Providencia', outlet, '2027-01-12T10:00').v[0],
    vuelta = ir(outlet, 'Providencia', '2027-01-12T17:00').v[0],
    c = ida.pasos[2],
    bien = {
      pasos: ['Tomen la Línea 1 con cartel San Pablo.', 'Combinen con la Línea 3.', `Suban al bus ${c.linea} en la parada ${c.sube.cod}.`],
      pago: 'Paguen con la Bip!.',
      vuelta: `Salgan antes de las ${vuelta.limite}.`,
      consejos: ['La **mochila** va adelante.'],
    };
  const m = pedido({ de: 'Providencia', a: outlet, personas: 2, ida, vuelta });
  assert.ok(m.includes('San Pablo') && m.includes(c.linea) && !m.includes('-33.'));
  assert.equal(revisar(bien, { ida, vuelta }).consejos[0], 'La mochila va adelante.');
  const con = (tx) => revisar({ ...bien, pasos: [tx, ...bien.pasos.slice(1)] }, { ida, vuelta });
  for (const mal of [
    'Tomen la Línea 5.',
    'Suban al bus 429.',
    'El B99 también sirve.',
    'La parada es PB1.',
    'Pasa a las 03:33.',
    'Usen la salida Z.',
    '',
  ])
    assert.equal(con(mal), null, mal);
  assert.equal(revisar({ ...bien, pasos: bien.pasos.slice(1) }, { ida, vuelta }), null);
  assert.equal(revisar(null, { ida, vuelta }), null);
});

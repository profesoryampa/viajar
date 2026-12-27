// Roaming: qué tiene cada persona según su empresa y si el pack alcanza para las fechas
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPRESAS, PAISES, opcionCel, packAlcanza } from '../lib/viajar/roaming.js';

const CASA = '2027-01-10',
  CHILE = { compra: CASA, sale: '2027-01-16', casa: CASA },
  PERU = { compra: '2027-01-15', sale: '2027-01-26', casa: CASA },
  en = (emp, modo, gb) => ({ chile: opcionCel({ emp, modo, gb }, 'chile', CHILE), peru: opcionCel({ emp, modo, gb }, 'peru', PERU) });

test('Claro: el abono de 2 GB cubre Chile y no Perú; el de 4 GB cubre los dos', () => {
  const dos = en('claro', 'abono', 2),
    cuatro = en('claro', 'abono', 4);
  assert.equal(dos.chile.est, 'plan');
  assert.equal(dos.peru.est, 'pack');
  assert.equal(dos.peru.pack.dias, 15);
  assert.ok(cuatro.chile.est === 'plan' && cuatro.peru.est === 'plan' && cuatro.peru.ok);
});

test('el pack elegido alcanza para toda la estadía, aunque haya uno más corto y barato', () => {
  const m = en('movistar', 'recarga');
  assert.deepEqual([m.chile.pack.dias, m.peru.pack.dias], [7, 15]);
  assert.deepEqual(m.peru.pack.sms, ['MUN5x15', '5678']);
  const p = en('personal', 'abono', 3);
  assert.equal(p.chile.est, 'plan');
  assert.deepEqual([p.peru.pack.dias, p.peru.pack.veces, p.peru.casa], [30, 1, true]);
});

test('si ningún pack cubre las fechas, dice cuántos hacen falta', () => {
  const o = opcionCel({ emp: 'claro', modo: 'recarga' }, 'peru', { compra: '2027-01-01', sale: '2027-01-20', casa: '2027-01-01' });
  assert.equal(o.pack.veces, 2);
  assert.equal(o.casa, false);
});

test('Personal con recarga no tiene packs: solo consumo suelto', () => {
  const p = en('personal', 'recarga');
  assert.equal(p.peru.est, 'suelto');
  assert.deepEqual([p.peru.suelto.p, p.peru.suelto.mb], [6600, 200]);
});

test('los datos dudosos no se dan por resueltos sin confirmarlos', () => {
  assert.equal(en('personal', 'abono', 8).peru.est, 'plan');
  assert.equal(en('personal', 'abono', 8).peru.ok, false);
  assert.equal(en('movistar', 'abono', 8).peru.ok, true);
  assert.equal(en('movistar', 'abono', 10).peru.ok, false);
});

test('pide lo que falta y no inventa datos', () => {
  assert.equal(opcionCel(undefined, 'peru', PERU).est, 'empresa');
  assert.equal(en('movistar', 'abono', null).peru.est, 'gigas');
  assert.equal(en('otra', 'abono', 4).peru.est, 'nose');
  assert.equal(opcionCel({ emp: 'claro', modo: 'abono', gb: 4 }, 'espana', PERU).est, 'nose');
  assert.equal(opcionCel({ emp: 'personal', modo: 'recarga' }, 'bolivia', PERU).est, 'nose');
});

test('un pack que vence el mismo día que salen no alcanza', () => {
  assert.equal(packAlcanza(11, '2027-01-15', '2027-01-26'), false);
  assert.equal(packAlcanza(12, '2027-01-15', '2027-01-26'), true);
});

test('los datos están completos y con enlaces seguros', () => {
  for (const E of Object.values(EMPRESAS)) {
    assert.match(E.web, /^https:\/\//);
    for (const x of [...E.packs, ...E.planes]) assert.ok(x.ps.length && x.ps.every((p) => PAISES[p]));
    for (const x of E.packs) assert.ok(x.gb > 0 && x.dias > 0 && x.p > 0 && x.n);
    assert.deepEqual(
      E.planes.map((x) => x.desde),
      E.planes.map((x) => x.desde).sort((a, b) => b - a),
    );
  }
});

// Salas VIP: con qué tarjeta se entra en cada aeropuerto, según el vuelo y la hora
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SALAS, abierta, conQue, puntosSala } from '../lib/viajar/salas.js';

const uno = (de, inter, sale = '12:00') => puntosSala([{ de, a: 'X', sale, llega: '', inter }])[0];

test('la misma ciudad cambia según el vuelo sea nacional o al exterior', () => {
  const nac = uno('Santiago de Chile', false, '13:26'),
    int = uno('Santiago de Chile', true, '06:54');
  assert.equal(nac.est, 'hay');
  assert.ok(nac.visa && nac.pp && !nac.banco);
  assert.equal(int.est, 'no');
});

test('en Lima no se entra con Visa y sí con Priority Pass', () => {
  const l = uno('Lima', true, '23:25');
  assert.ok(!l.visa && l.pp && !l.banco);
  assert.equal(conQue(l), 'con American Express que tenga Priority Pass; con Visa, no');
});

test('la sala de Salta figura cerrada para cualquier vuelo', () => {
  for (const i of [true, false, null]) assert.equal(uno('Salta', i).est, 'cerrada');
});

test('un vuelo con escalas tiene un punto por aeropuerto y no cuenta el de llegada', () => {
  const p = puntosSala([
    { de: 'Lima', a: 'Santiago de Chile', sale: '23:25', llega: '04:58', inter: true },
    { de: 'Santiago de Chile', a: 'Mendoza', sale: '06:54', llega: '08:00', inter: true },
    { de: 'Mendoza', a: 'Salta', sale: '09:40', llega: '11:20', inter: false },
  ]);
  assert.deepEqual(
    p.map((x) => [x.ciudad, x.est, x.espera, x.entra]),
    [
      ['Lima', 'hay', null, false],
      ['Santiago de Chile', 'no', 116, false],
      ['Mendoza', 'hay', 100, true],
    ],
  );
  assert.equal(conQue(p[2]), 'con Visa y con American Express');
});

test('el horario se mira una hora antes de salir, también si cierra después de la medianoche', () => {
  const d = SALAS.lima.int.s[1];
  assert.ok(abierta(d, '23:25'));
  assert.ok(abierta(d, '01:30'));
  assert.ok(!abierta(d, '06:00'));
  const m = SALAS.mendoza.nac.s[0];
  assert.ok(abierta(m, '09:40'));
  assert.ok(!abierta(m, '06:50'));
  assert.ok(abierta(m, ''));
  assert.equal(conQue(uno('Mendoza', false, '05:30')), 'cerrada a la hora de su vuelo');
});

test('si no hay datos del aeropuerto o no se sabe el país, no inventa', () => {
  assert.equal(uno('Bariloche', false).est, 'nose');
  assert.equal(uno('Lima', null).est, 'nose');
  assert.equal(puntosSala([]).length, 0);
});

test('los nombres con acentos o mayúsculas encuentran su aeropuerto', () => {
  assert.equal(uno('  LIMA ', true).est, 'hay');
});

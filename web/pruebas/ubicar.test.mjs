// Qué ciudad y qué terminal elige la app, con respuestas reales de los buscadores (Open-Meteo y OpenStreetMap)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { claseLugar, comoFigura, direccionDe, kmEntre, mejorCiudad, mejorEstacion } from '../lib/viajar/ubicar.js';

const { ciudades, estaciones } = JSON.parse(readFileSync(new URL('./ubicar.datos.json', import.meta.url), 'utf8'));

test('entre ciudades con el mismo nombre elige la de los países cercanos', () => {
  const pais = (c) => mejorCiudad(ciudades[c], c)?.country_code;
  for (const [c, p] of Object.entries({ 'La Paz': 'BO', 'San Juan': 'AR', 'Santa Rosa': 'AR', Ilo: 'PE', Belén: 'AR' }))
    assert.equal(pais(c), p, c);
});

test('las ciudades conocidas de otros países no cambian', () => {
  for (const c of ['Valencia', 'Toledo', 'Cartagena', 'Miami', 'Londres', 'Lima', 'Iquique', 'Arequipa', 'Salta', 'Santiago'])
    assert.equal(mejorCiudad(ciudades[c], c), ciudades[c][0], c);
});

test('si aclaran el país, se respeta', () => {
  assert.equal(mejorCiudad(ciudades['La Paz'], 'La Paz', 'México').country_code, 'MX');
  assert.equal(mejorCiudad(ciudades['San Juan'], 'San Juan', 'Puerto Rico').country_code, 'PR');
  assert.equal(mejorCiudad([], 'Nada'), null);
});

test('los nombres de siempre van a la ciudad que corresponde', () => {
  assert.deepEqual(comoFigura('Tucumán'), ['San Miguel de Tucumán', 'Argentina']);
  assert.deepEqual(comoFigura('tucuman'), ['San Miguel de Tucumán', 'Argentina']);
  assert.equal(comoFigura('Lima'), null);
});

test('elige la terminal de la ciudad y no la de un pueblo vecino', () => {
  const bus = (c) => mejorEstacion(estaciones.bus[c].lugares, 'bus', c, estaciones.bus[c].centro);
  const esperado = {
    salta: /de Salta$/,
    tucuman: /San Miguel de Tucum/,
    cordoba: /Ómnibus Córdoba$/,
    rosario: /Mariano Moreno/,
    'la serena': /La Serena$/,
    calama: /Calama$/,
    cusco: /Terrestre de Cusco$/,
    'la paz': /Buses La Paz$/,
  };
  for (const [c, r] of Object.entries(esperado)) {
    const e = bus(c);
    assert.match(e?.txt ?? 'nada', r, c);
    assert.ok(kmEntre(estaciones.bus[c].centro, e) < 5, c);
  }
});

test('si no está claro cuál es, no inventa una terminal', () => {
  assert.equal(mejorEstacion(estaciones.bus.montevideo.lugares, 'bus', 'montevideo', estaciones.bus.montevideo.centro), null);
  assert.equal(mejorEstacion([], 'bus', 'salta', estaciones.bus.salta.centro), null);
});

test('elige el aeropuerto comercial y no un aeroclub', () => {
  const esperado = { tucuman: /Teniente General Benj/, cordoba: /Taravella/, 'la paz': /El Alto/, calama: /El Loa/ };
  for (const [c, r] of Object.entries(esperado))
    assert.match(mejorEstacion(estaciones.avion[c].lugares, 'avion', c, estaciones.avion[c].centro)?.txt ?? 'nada', r, c);
});

test('la dirección de un lugar se arma sin repetir ni inventar', () => {
  const d = (calle, numero, comuna, ciudad) => direccionDe({ calle, numero, comuna, ciudad });
  assert.equal(d('Matucana', '501', 'Quinta Normal', 'Santiago'), 'Matucana 501, Quinta Normal, Santiago');
  assert.equal(d('Santa Catalina', '301', 'Arequipa', 'Arequipa'), 'Santa Catalina 301, Arequipa');
  assert.equal(d('General José María Paz', '262', undefined, 'Mendoza'), 'General José María Paz 262, Mendoza');
  assert.equal(d(undefined, '262', '', 'Iquique'), 'Iquique'); // un número sin calle no sirve
  assert.equal(d(), '');
});

test('el tipo de lugar sale de cómo figura en el mapa', () => {
  const casos = {
    'shop:mall': 'compras',
    'landuse:retail': 'compras',
    'amenity:marketplace': 'compras',
    'amenity:restaurant': 'comida',
    'tourism:museum': 'museo',
    'historic:monument': 'museo',
    'natural:beach': 'verde',
    'leisure:park': 'verde',
    'tourism:viewpoint': 'paseo',
    'amenity:bank': 'otro',
  };
  for (const [k, v] of Object.entries(casos)) assert.equal(claseLugar(...k.split(':')), v, k);
  assert.equal(claseLugar(undefined, undefined), 'otro');
});

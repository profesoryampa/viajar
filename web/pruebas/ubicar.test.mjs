// Qué ciudad y qué terminal elige la app, con respuestas reales de los buscadores (Open-Meteo y OpenStreetMap)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  busquedas,
  claseLugar,
  comoFigura,
  direccionDe,
  esSeguro,
  kmEntre,
  mejorCiudad,
  mejorEstacion,
  parecido,
  partirDireccion,
} from '../lib/viajar/ubicar.js';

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
    'amenity:bus_station': 'traslado',
    'railway:station': 'traslado',
    'building:train_station': 'traslado',
    'amenity:ferry_terminal': 'traslado',
    'aeroway:aerodrome': 'traslado',
    'highway:bus_stop': 'traslado',
    'highway:residential': 'otro',
    'amenity:bank': 'otro',
  };
  for (const [k, v] of Object.entries(casos)) assert.equal(claseLugar(...k.split(':')), v, k);
  assert.equal(claseLugar(undefined, undefined), 'otro');
  // por el nombre, solo si el mapa no dice qué es
  assert.equal(claseLugar('landuse', 'industrial', 'Puerto de Iquique'), 'traslado');
  assert.equal(claseLugar('', '', 'Terminal De Ómnibus de Mendoza'), 'traslado');
  assert.equal(claseLugar('', '', 'Estación Baquedano'), 'traslado');
  assert.equal(claseLugar('amenity', 'fuel', 'Estación de servicio YPF'), 'otro');
  assert.equal(claseLugar('highway', 'residential', 'Puerto de Palos'), 'otro');
  assert.equal(claseLugar('amenity', 'restaurant', 'Puerto del Sol'), 'comida');
});

test('las direcciones copiadas de Google Maps quedan sin lo que el mapa no entiende', () => {
  const limpia = (x) => partirDireccion(x).limpia;
  for (const [tx, queda] of [
    ['San Ignacio 500, Y 300, Quilicura, Región Metropolitana, Chile', 'San Ignacio 500, Quilicura'],
    [
      "Av. Libertador Bernardo O'Higgins 1449, 8340518 Santiago, Región Metropolitana, Chile",
      "Av. Libertador Bernardo O'Higgins 1449, Santiago",
    ],
    ['Matucana 501, 8500000 Santiago, Quinta Normal, Región Metropolitana, Chile', 'Matucana 501, Santiago, Quinta Normal'],
    ['Av. Simón Bolívar 1515, Pueblo Libre 15084, Perú', 'Av. Simón Bolívar 1515, Pueblo Libre'],
    ['Av. Javier Prado Este 4200, Local 12, Santiago de Surco 15023, Perú', 'Av. Javier Prado Este 4200, Santiago de Surco'],
    ['Plaza Mayor, Lima 15001, Perú', 'Plaza Mayor, Lima'],
    ['25 de Mayo 300, A4400 Salta, Argentina', '25 de Mayo 300, Salta'],
    ['H7GM+3C Quilicura, Chile', 'Quilicura'],
    ['San Ignacio N° 500, Quilicura', 'San Ignacio 500, Quilicura'],
    ['San Ignacio, 500, Quilicura', 'San Ignacio 500, Quilicura'],
    [
      'Arauco Premium Outlet Buenaventura\nSan Ignacio 500, Y 300, Quilicura',
      'Arauco Premium Outlet Buenaventura, San Ignacio 500, Quilicura',
    ],
    ['Museo Larco', 'Museo Larco'],
    ['Merced 838', 'Merced 838'],
    ['', ''],
  ])
    assert.equal(limpia(tx), queda, tx);
});

test('separa nombre, calle, número y comuna, y prueba también con «Avenida»', () => {
  const d = partirDireccion('Arauco Premium Outlet Buenaventura, San Ignacio 5000, Y 300, Quilicura, Chile');
  assert.deepEqual([d.nombre, d.calle, d.numero, d.zona], ['Arauco Premium Outlet Buenaventura', 'San Ignacio', '5000', 'Quilicura']);
  assert.deepEqual(busquedas(partirDireccion('San Ignacio 500, Y 300, Quilicura, Región Metropolitana, Chile')), [
    'San Ignacio 500, Quilicura',
    'Avenida San Ignacio 500, Quilicura',
    'San Ignacio, Quilicura',
  ]);
  assert.deepEqual(busquedas(partirDireccion('Museo Larco')), ['Museo Larco']);
  assert.deepEqual(busquedas(partirDireccion('Barrio Lastarria, Santiago')), [
    'Barrio Lastarria, Santiago',
    'Barrio Lastarria',
    'Lastarria',
  ]);
});

test('entre lo que hay en una dirección, primero el shopping de esa comuna', () => {
  const d = partirDireccion('San Ignacio 500, Y 300, Quilicura, Región Metropolitana, Chile'),
    x = (nom, via, num, sub, mayor) => ({ nom, via, num, sub, dir: '', mayor });
  const outlet = parecido(x('Arauco Premium Outlet Buenaventura', 'Avenida San Ignacio', '500', 'Quilicura, Santiago', true), d),
    local = parecido(x('Tarragona', 'Avenida San Ignacio', '500', 'Quilicura, Santiago', false), d),
    otraComuna = parecido(x('Tesla Supercharger', 'San Ignacio', '500', 'Lampa, Chicauma', false), d);
  assert.ok(outlet > local && local > otraComuna);
  assert.equal(esSeguro(x('Outlet', 'Avenida San Ignacio', '500', 'Quilicura', true), d), true);
  assert.equal(esSeguro(x('Tesla Supercharger', 'San Ignacio', '500', 'Lampa, Chicauma', false), d), false); // se pregunta
  assert.equal(parecido(x('Café', 'San Ignacio', '720', 'Quilicura', false), d), 0); // otro número no es
  assert.equal(parecido(x('Museo Larco Café', '', '', 'Lima', false), partirDireccion('Museo de Oro')), 0);
});

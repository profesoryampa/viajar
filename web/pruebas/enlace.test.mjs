// Enlaces de Google Maps: qué lugar es y dónde queda
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conTexto, deGoogle, seAbre } from '../lib/viajar/enlace.js';
import { busquedas, partirDireccion } from '../lib/viajar/ubicar.js';

const TERMINAL =
  'https://www.google.com/maps/place/Terminal+De+%C3%93mnibus+de+Mendoza/@-32.8943433,-68.8305207,17z/data=!3m1!4b1!4m6!3m5!1s0x967e093c495d1ce3:0x7798543506fb42c6!8m2!3d-32.8943433!4d-68.8305207!16s%2Fg%2F11ck1bxfhk!18m1!1e1?entry=tts';
const celular = (tx) => encodeURIComponent(tx).replace(/%20/g, '+');

test('reconoce el enlace corto de «Compartir», solo o con texto', () => {
  const url = 'https://maps.app.goo.gl/gRDibgDY9WrLdCdv7';
  assert.deepEqual(deGoogle(url), { enlace: true, corto: true, url, resto: '' });
  assert.deepEqual(deGoogle('maps.app.goo.gl/gRDibgDY9WrLdCdv7'), { enlace: true, corto: true, url, resto: '' });
  assert.deepEqual(deGoogle(`Terminal de Mendoza, ${url}.`), { enlace: true, corto: true, url, resto: 'Terminal de Mendoza' });
  assert.equal(deGoogle('https://goo.gl/maps/abc').corto, true);
  assert.equal(deGoogle('https://share.google/abc').corto, true);
  assert.equal(deGoogle('https://www.google.com/share.google?q=abc').corto, true); // paso intermedio
});

test('del enlace largo salen el nombre y el punto exacto', () => {
  assert.deepEqual(deGoogle(TERMINAL), {
    enlace: true,
    lat: -32.894343,
    lon: -68.830521,
    nombre: 'Terminal De Ómnibus de Mendoza',
    dir: '',
  });
  // el punto del lugar manda sobre el centro de la pantalla
  const x = deGoogle('https://www.google.com/maps/place/Museo+Larco/@-12.05,-77.01,15z/data=!3m1!4b1!3d-12.0725!4d-77.0709');
  assert.deepEqual([x.lat, x.lon, x.nombre], [-12.0725, -77.0709, 'Museo Larco']);
  // una dirección no es un nombre, y un nombre puede tener comas
  const d = deGoogle('https://www.google.cl/maps/place/San+Ignacio+500,+8710022+Quilicura/@-33.3,-70.7,17z/data=!3d-33.332!4d-70.704');
  assert.deepEqual([d.nombre, d.dir], ['', 'San Ignacio 500, Quilicura']);
  assert.equal(deGoogle('https://www.google.com/maps/place/Arte,+Cultura+y+Vino/@-33.3,-70.7,17z').nombre, 'Arte, Cultura y Vino');
});

test('del enlace del celular salen el nombre y la dirección, aunque no traiga el punto', () => {
  const tx = 'Terminal De Ómnibus de Mendoza, Juan B. Alberdi s/n, M5519 Guaymallén, Mendoza',
    va = { enlace: true, nombre: 'Terminal De Ómnibus de Mendoza', dir: 'Juan B. Alberdi s/n, Guaymallén, Mendoza' };
  assert.deepEqual(deGoogle(`https://www.google.com/maps/place/${celular(tx)}/data=!4m2!3m1!1s0x967e:0x7798!18m1!1e1?entry=gps`), va);
  assert.deepEqual(deGoogle(`https://maps.google.com/?q=${celular(tx)}&ftid=0x967e:0x7798`), va);
});

test('un punto suelto, una búsqueda, un recorrido y un enlace sin datos', () => {
  const p = { lat: -33.4378, lon: -70.6505 };
  assert.deepEqual(deGoogle('-33.4378, -70.6505'), p);
  for (const u of [
    'https://www.google.com/maps/search/-33.4378,+-70.6505?entry=tts',
    'https://www.google.com/maps?q=-33.4378,-70.6505',
    'https://www.google.com/maps/@-33.4378,-70.6505,15z',
  ])
    assert.deepEqual(deGoogle(u), { enlace: true, ...p, nombre: '', dir: '' }, u);
  const marcado = deGoogle(
    `https://www.google.com/maps/place/${encodeURIComponent('33°26\'16.1"S 70°39\'01.8"W')}/@-33.4,-70.6,17z/data=!3d-33.4378!4d-70.6505`,
  );
  assert.deepEqual([marcado.nombre, marcado.lat.toFixed(3), marcado.lon.toFixed(3)], ['', '-33.438', '-70.650']);
  // lo que se ve en pantalla no es el lugar buscado
  assert.deepEqual(deGoogle('https://www.google.com/maps/search/Museo+Larco/@-12.05,-77.01,15z'), {
    enlace: true,
    nombre: 'Museo Larco',
    dir: '',
  });
  const r = deGoogle(
    'https://www.google.com/maps/dir/Hotel+Uno/Museo+Larco/@-12.06,-77.03,14z/data=!4m13!1m5!2m2!1d-77.0282!2d-12.0464!1m5!2m2!1d-77.0709!2d-12.0725',
  );
  assert.deepEqual([r.nombre, r.lat, r.lon], ['Museo Larco', -12.0725, -77.0709]);
  assert.deepEqual(deGoogle('https://maps.google.com/?cid=8617730473700573894'), { enlace: true, vacio: true });
  for (const tx of ['', 'Museo Larco', 'San Ignacio 500, Quilicura', 'https://www.booking.com/hotel/google'])
    assert.equal(deGoogle(tx), null, tx);
});

test('el texto copiado junto con el enlace completa lo que falta', () => {
  const g = conTexto(deGoogle(TERMINAL), 'Terminal De Ómnibus de Mendoza, Juan B. Alberdi s/n, M5519 Guaymallén, Mendoza');
  assert.deepEqual([g.nombre, g.dir], ['Terminal De Ómnibus de Mendoza', 'Juan B. Alberdi s/n, Guaymallén, Mendoza']);
});

test('el servidor solo abre enlaces de Google', () => {
  const abre = (x) => seAbre(new URL(x));
  for (const x of [
    'https://maps.app.goo.gl/a',
    'https://goo.gl/maps/a',
    'https://share.google/a',
    'https://www.google.com/share.google?q=a',
  ])
    assert.equal(abre(x), true, x);
  for (const x of [
    'http://maps.app.goo.gl/a',
    'https://maps.app.goo.gl:8443/a',
    'https://u:c@maps.app.goo.gl/a',
    'https://maps.app.goo.gl.otro.com/a',
    'https://127.0.0.1/a',
    'https://localhost/a',
    'https://google.xyz/maps',
  ])
    assert.equal(abre(x), false, x);
});

test('una calle sin número se separa del nombre y de la comuna', () => {
  const d = partirDireccion('Terminal De Ómnibus de Mendoza, Juan B. Alberdi s/n, M5519 Guaymallén, Mendoza');
  assert.deepEqual([d.nombre, d.calle, d.numero, d.zona], ['Terminal De Ómnibus de Mendoza', 'Juan B. Alberdi', '', 'Guaymallén']);
  assert.deepEqual(busquedas(d), [
    'Terminal De Ómnibus de Mendoza, Guaymallén',
    'Terminal De Ómnibus de Mendoza',
    'Juan B. Alberdi, Guaymallén',
  ]);
});

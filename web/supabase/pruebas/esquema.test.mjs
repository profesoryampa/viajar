// Prueba la migración: que guardar y leer devuelva lo mismo, y que cada persona acceda solo a lo suyo.
//   npm test
// Para probar además con una copia exportada de la app:  COPIA=ruta/al/archivo.json npm test
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { crearBase } from './base.mjs';

let db, como, ana, beto, caro;
before(async () => {
  const b = await crearBase();
  ({ db, como } = b);
  ana = await b.crearPersona('ana@example.com');
  beto = await b.crearPersona('beto@example.com');
  caro = await b.crearPersona('caro@example.com');
});

const guardar = async (quien, id, version, viaje) =>
  (await como(quien, 'select public.guardar_viaje($1, $2, $3) r', [id, version, JSON.stringify(viaje)]))[0].r;
const leer = async (quien, id) => (await como(quien, 'select public.leer_viaje($1) r', [id]))[0].r;
const invitar = async (quien, id) => (await como(quien, 'select public.crear_invitacion($1) r', [id]))[0].r;
const aceptar = async (quien, codigo) => (await como(quien, 'select public.aceptar_invitacion($1) r', [codigo]))[0].r;
const rechaza = (p, codigo) => assert.rejects(p, (e) => (codigo ? e.code === codigo : true));

const ejemplo = (id = randomUUID()) => ({
  id,
  nombre: 'Costa del Pacífico',
  desde: '2027-01-11',
  hasta: '2027-01-27',
  viajeros: ['Ana', 'Beto'],
  presupuesto: 2500000,
  presViaje: null,
  moneda: 'ARS',
  ciudades: ['Tacna'],
  notasCiudad: { Tacna: 'Feria «Polvos Rosados»' },
  prep: { sag: true, seguro: false },
  lugares: [
    { id: 'l1', c: 'Lima', nombre: 'Museo', direccion: 'Calle 123, Lima', pos: { lat: -12.07, lon: -77.07 }, clase: 'museo', nota: '' },
  ],
  ruta: {
    salida: 'Córdoba',
    vuelta: { id: 'v1', ciudad: 'Córdoba', medio: 'avion', noct: false, sale: '', dur: 95 },
    paradas: [
      { id: 'p1', ciudad: 'Mendoza', noches: 0, medio: 'bus', noct: true, fijo: false },
      { id: 'p2', ciudad: 'Santiago', noches: null, medio: 'bus', hr: { k: 'Mendoza|Santiago', h: 8.5 } },
    ],
  },
  items: [
    {
      id: 'i1',
      clase: 'tramo',
      tipo: 'avion',
      origen: 'Lima',
      destino: 'Córdoba',
      fecha: '2027-01-26',
      fechaFin: '2027-01-27',
      hora: '23:55',
      horaFin: '',
      estado: 'pagado',
      paga: 'antes',
      pagoEl: '2026-12-01',
      forma: 'credito',
      cobro: { monto: 312.4, moneda: 'USD' },
      porPersona: true,
      notas: '',
      opciones: [
        { id: 'o1', proveedor: 'Línea', precio: 156.2, moneda: 'USD', link: '', nota: 'con mochila' },
        { id: 'o2', proveedor: '', precio: null, moneda: 'USD', link: 'https://example.com', nota: '' },
      ],
      elegida: 'o1',
      escalas: [{ ciudad: 'Santiago', llega: '03:10', sale: '06:00', cambio: '' }],
      agOjo: true,
      sep: [
        { id: 'Ana', codigo: 'AAA111', apellido: 'Pérez', agNom: '', agCod: '', precio: 156.2, moneda: 'USD' },
        { id: 'Beto', codigo: 'BBB222', apellido: '', agNom: 'Agencia', agCod: '9-9', agOjo: true, precio: null, moneda: 'USD' },
      ],
      chk: ['Ana'],
      eq: { mano: 1, bod: 0, kgP: null },
      partidaPos: { lat: -12.0464, lon: -77.0428 },
      partida: 'Hostel',
      ord: 3,
    },
    {
      id: 'i2',
      clase: 'hospedaje',
      tipo: 'hostel',
      ciudad: 'Lima',
      nombre: 'A definir',
      fecha: '',
      fechaFin: '2027-02-30',
      horaIn: '14:00',
      horaOut: '9:30',
      estado: 'idea',
      porPersona: false,
      opciones: [],
      elegida: null,
      auto: true,
      par: 'p2',
      sep: [],
      cobro: null,
    },
  ],
  gastos: [
    { id: 'g1', desc: 'Empanadas', monto: 12.5, moneda: 'PEN', forma: 'efectivo', cat: 'Comida', fecha: '2027-01-20', pagoPor: 'Ana' },
    { id: 'g2', desc: '', monto: 3, moneda: 'PEN', cat: 'Otros', fecha: '2027-01-20', pagoPor: '' },
  ],
});

test('lo que se lee es igual a lo que se guardó', async () => {
  const v = ejemplo();
  assert.deepEqual(await guardar(ana, v.id, 0, v), { guardado: true, version: 1 });
  const r = await leer(ana, v.id);
  assert.equal(r.version, 1);
  assert.deepEqual(r.viaje, v);
  v.items.reverse();
  v.gastos.pop();
  v.ruta.paradas.pop();
  delete v.ruta.vuelta;
  v.nombre = 'Otro nombre';
  assert.deepEqual(await guardar(ana, v.id, 1, v), { guardado: true, version: 2 });
  assert.deepEqual((await leer(ana, v.id)).viaje, v);
  delete v.ruta;
  await guardar(ana, v.id, 2, v);
  assert.deepEqual((await leer(ana, v.id)).viaje, v);
});

test('los datos quedan en sus columnas, no en «extra»', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  const [i] = await como(
    ana,
    `select fecha::text, hora::text, cobro_monto::float m, partida_lat::float la, extra from items where viaje_id = $1 and id = 'i1'`,
    [v.id],
  );
  assert.deepEqual([i.fecha, i.hora, i.m, i.la], ['2027-01-26', '23:55:00', 312.4, -12.0464]);
  assert.deepEqual(i.extra, { chk: ['Ana'], ord: 3, horaFin: '' });
  const [r] = await como(ana, `select codigo from reservas where viaje_id = $1 and persona = 'Beto'`, [v.id]);
  assert.equal(r.codigo, 'BBB222');
  const [t] = await como(ana, `select salida, extra from viajes where id = $1`, [v.id]);
  assert.deepEqual(t, { salida: 'Córdoba', extra: { presViaje: null, lugares: v.lugares } });
});

test('valores raros: nada se pierde ni se rompe', async () => {
  const raros = [
    null,
    '',
    0,
    -1,
    1.5,
    1e21,
    true,
    false,
    'texto',
    '2027-13-40',
    '2027-01-05',
    '24:00',
    '08:05',
    [],
    {},
    ['a'],
    [1],
    { monto: 1 },
    { monto: '1', moneda: 'USD' },
    { lat: 1, lon: null },
    '\u00e1 "comillas" \\ \n',
  ];
  let s = 7;
  const azar = (n) => (s = (s * 16807) % 2147483647) % n;
  const llenar = (base, claves) => {
    for (const k of claves) {
      const n = azar(raros.length + 4);
      if (n < raros.length) base[k] = raros[n];
    }
    return base;
  };
  for (let n = 0; n < 60; n++) {
    const v = { ...ejemplo() };
    llenar(v, ['desde', 'hasta', 'presupuesto', 'presViaje', 'moneda', 'prep', 'nuevo']);
    v.ruta = llenar({ paradas: [llenar({ id: 'p1' }, ['ciudad', 'noches', 'medio', 'noct', 'fijo', 'sale', 'dur', 'hr'])] }, [
      'salida',
      'vuelta',
      'otro',
    ]);
    if (v.ruta.vuelta && !Array.isArray(v.ruta.vuelta) && typeof v.ruta.vuelta === 'object') v.ruta.vuelta.id = 'v';
    v.items = [0, 1, 2].map((x) => ({
      ...llenar({ id: 'i' + x, clase: 'tramo' }, [
        'tipo',
        'origen',
        'destino',
        'ciudad',
        'nombre',
        'direccion',
        'fecha',
        'fechaFin',
        'hora',
        'horaFin',
        'horaIn',
        'horaOut',
        'paga',
        'pagoEl',
        'forma',
        'cobro',
        'porPersona',
        'elegida',
        'codigo',
        'apellido',
        'agNom',
        'agCod',
        'agOjo',
        'notas',
        'lugarSale',
        'partida',
        'partidaPos',
        'checkin',
        'checkinHecho',
        'eq',
        'escalas',
        'par',
        'auto',
        'cualquiera',
      ]),
      opciones: [llenar({ id: 'o' }, ['proveedor', 'precio', 'moneda', 'link', 'nota', 'x'])],
      sep: [llenar({ id: 'Ana' }, ['codigo', 'apellido', 'agNom', 'agCod', 'agOjo', 'precio', 'moneda', 'x'])],
    }));
    v.gastos = [llenar({ id: 'g' }, ['desc', 'monto', 'moneda', 'forma', 'cat', 'fecha', 'pagoPor', 'x'])];
    await guardar(ana, v.id, 0, v);
    assert.deepEqual((await leer(ana, v.id)).viaje, v);
  }
});

test('si otra persona guardó antes, no la pisa', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  await guardar(ana, v.id, 1, { ...v, nombre: 'Segundo' });
  assert.deepEqual(await guardar(ana, v.id, 1, { ...v, nombre: 'Atrasado' }), { guardado: false, version: 2 });
  assert.deepEqual(await guardar(ana, v.id, 0, { ...v, nombre: 'Atrasado' }), { guardado: false, version: 2 });
  assert.equal((await leer(ana, v.id)).viaje.nombre, 'Segundo');
});

test('un guardado con error no deja nada a medias', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  await rechaza(guardar(ana, v.id, 1, { ...v, nombre: 'Roto', items: [v.items[0], v.items[0]] }), '23505');
  await rechaza(guardar(ana, v.id, 1, { ...v, nombre: 'Roto', items: [{ id: 'x', clase: 'otra' }] }), '23514');
  await rechaza(guardar(ana, v.id, 1, { nombre: 'Roto' }), '22023');
  const r = await leer(ana, v.id);
  assert.equal(r.version, 1);
  assert.deepEqual(r.viaje, v);
});

const TABLAS = ['viajes', 'viaje_miembros', 'invitaciones', 'paradas', 'items', 'opciones', 'reservas', 'gastos', 'documentos'];
test('quien no es parte del viaje no ve ni cambia nada', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  await invitar(ana, v.id);
  await como(
    ana,
    `insert into documentos (viaje_id, id, item_id, nombre, tipo, tamano) values ($1, 'documento1', 'i1', 'a.pdf', 'application/pdf', 10)`,
    [v.id],
  );
  assert.equal(await leer(caro, v.id), null);
  for (const t of TABLAS) {
    const c = t === 'viajes' ? 'id' : 'viaje_id';
    assert.equal((await como(ana, `select 1 from ${t} where ${c} = $1`, [v.id])).length > 0, true, t);
    assert.equal((await como(caro, `select 1 from ${t} where ${c} = $1`, [v.id])).length, 0, t);
    await rechaza(como(null, `select 1 from ${t}`), '42501');
  }
  await rechaza(guardar(caro, v.id, 0, v), 'P0002');
  await rechaza(guardar(caro, v.id, 1, v), 'P0002');
  await rechaza(invitar(caro, v.id), '42501');
  await rechaza(como(caro, `insert into gastos (viaje_id, id, orden) values ($1, 'x', 1)`, [v.id]), '42501');
  assert.equal((await como(caro, `update items set notas = 'x' where viaje_id = $1 returning 1`, [v.id])).length, 0);
  assert.equal((await como(caro, `delete from gastos where viaje_id = $1 returning 1`, [v.id])).length, 0);
  await rechaza(como(caro, `insert into viaje_miembros (viaje_id, persona_id, rol) values ($1, $2, 'dueno')`, [v.id, caro]), '42501');
  assert.equal((await como(caro, `select 1 from perfiles where id = $1`, [ana])).length, 0);
  await como(caro, 'select public.quitar_viaje($1)', [v.id]);
  assert.deepEqual((await leer(ana, v.id)).viaje, v);
});

test('sin ingresar no se puede llamar a ninguna función', async () => {
  for (const f of [
    'listar_viajes()',
    `leer_viaje('${randomUUID()}')`,
    `guardar_viaje('${randomUUID()}', 0, '{}')`,
    `aceptar_invitacion('x')`,
    `quitar_viaje('${randomUUID()}')`,
    `crear_invitacion('${randomUUID()}')`,
  ])
    await rechaza(como(null, `select public.${f}`), '42501');
});

test('invitaciones: un solo uso, y la persona invitada puede cambiar el viaje', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  const codigo = await invitar(ana, v.id);
  assert.match(codigo, /^[0-9a-f]{64}$/);
  assert.equal(await aceptar(beto, 'cualquiera'), null);
  assert.equal(await aceptar(ana, codigo), v.id); // quien ya es parte no la gasta
  assert.equal(await aceptar(beto, codigo), v.id);
  assert.equal(await aceptar(caro, codigo), null);
  assert.deepEqual((await leer(beto, v.id)).viaje, v);
  assert.deepEqual(await guardar(beto, v.id, 1, { ...v, nombre: 'De Beto' }), { guardado: true, version: 2 });
  const l = await como(beto, 'select * from public.listar_viajes() where id = $1', [v.id]);
  assert.deepEqual(l, [{ id: v.id, version: 2, docs: 0, rol: 'editor', borrado: false }]);
  assert.equal((await como(beto, 'select nombre from perfiles where id = $1', [ana]))[0].nombre, 'ana');
  await rechaza(invitar(beto, v.id), '42501'); // solo invita quien lo creó

  const vencida = await invitar(ana, v.id);
  await db.query(`update invitaciones set vence = now() - interval '1 minute' where usada is null and viaje_id = $1`, [v.id]);
  assert.equal(await aceptar(caro, vencida), null);

  // Quien fue invitado no puede quitar al dueño ni hacerse dueño; el dueño sí lo puede quitar
  assert.equal((await como(beto, `delete from viaje_miembros where viaje_id = $1 and persona_id = $2 returning 1`, [v.id, ana])).length, 0);
  await rechaza(como(beto, `update viaje_miembros set rol = 'dueno' where viaje_id = $1`, [v.id]), '42501');
  assert.equal((await como(ana, `delete from viaje_miembros where viaje_id = $1 and persona_id = $2 returning 1`, [v.id, beto])).length, 1);
  assert.equal(await leer(beto, v.id), null);
});

test('borrar: lo decide quien creó el viaje, y se puede recuperar', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  await aceptar(beto, await invitar(ana, v.id));
  await rechaza(como(beto, 'update viajes set borrado = now() where id = $1', [v.id]), '42501');
  await como(beto, 'select public.quitar_viaje($1)', [v.id]); // para quien fue invitado es salir
  assert.equal(await leer(beto, v.id), null);
  assert.deepEqual((await leer(ana, v.id)).viaje, v);
  await aceptar(beto, await invitar(ana, v.id));
  await como(ana, 'select public.quitar_viaje($1)', [v.id]);
  assert.equal(await leer(ana, v.id), null);
  assert.equal((await como(beto, 'select borrado from public.listar_viajes() where id = $1', [v.id]))[0].borrado, true);
  await rechaza(guardar(beto, v.id, 2, v), 'P0002');
  await rechaza(guardar(beto, v.id, 0, v), '42501');
  assert.deepEqual(await guardar(ana, v.id, 0, v), { guardado: true, version: 3 });
  assert.deepEqual((await leer(beto, v.id)).viaje, v);
  assert.equal((await leer(ana, v.id)).version, 3);
});

test('archivos: siguen al viaje y avisan a los demás', async () => {
  const v = ejemplo();
  await guardar(ana, v.id, 0, v);
  const poner = (quien, id, item) =>
    como(
      quien,
      `insert into documentos (viaje_id, id, item_id, nombre, tipo, tamano, de_quien, agregado) values ($1, $2, $3, 'pasaje.pdf', 'application/pdf', 1000, 'Ana', to_timestamp(1766600000.123))`,
      [v.id, id, item],
    );
  await poner(ana, 'documento1', 'i1');
  await poner(ana, 'documento2', 'i2');
  await rechaza(poner(ana, 'documento3', 'no-existe'), '23503');
  await rechaza(poner(caro, 'documento4', 'i1'), '42501');
  let d = (await como(ana, 'select public.listar_documentos($1) r', [v.id]))[0].r;
  assert.equal(d.version, 2);
  assert.deepEqual(d.documentos[0], {
    id: 'documento1',
    item_id: 'i1',
    nombre: 'pasaje.pdf',
    tipo: 'application/pdf',
    tamano: 1000,
    de_quien: 'Ana',
    agregado: 1766600000123,
  });
  await guardar(ana, v.id, 1, v);
  d = (await como(ana, 'select public.listar_documentos($1) r', [v.id]))[0].r;
  assert.equal(d.documentos.length, 2, 'guardar el viaje no toca los archivos');
  await guardar(ana, v.id, 2, { ...v, items: [v.items[0]] });
  d = (await como(ana, 'select public.listar_documentos($1) r', [v.id]))[0].r;
  assert.deepEqual([d.version, d.documentos.map((x) => x.id)], [3, ['documento1']], 'al borrar el tramo se va su archivo');

  const subir = (quien, ruta) => como(quien, `insert into storage.objects (bucket_id, name) values ('documentos', $1)`, [ruta]);
  await subir(ana, v.id + '/documento1');
  await rechaza(subir(caro, v.id + '/otro'), '42501');
  await rechaza(subir(ana, 'suelto'), '42501');
  assert.equal((await como(ana, 'select 1 from storage.objects')).length, 1);
  assert.equal((await como(caro, 'select 1 from storage.objects')).length, 0);
  assert.equal((await como(caro, 'delete from storage.objects returning 1')).length, 0);
});

test('perfil: cada persona cambia solo su nombre', async () => {
  await como(ana, `update perfiles set nombre = 'Ana P.' where id = $1`, [ana]);
  assert.equal((await como(ana, 'select nombre from perfiles where id = $1', [ana]))[0].nombre, 'Ana P.');
  await rechaza(como(ana, `update perfiles set correo = 'x' where id = $1`, [ana]), '42501');
  assert.equal((await como(ana, `update perfiles set nombre = 'x' where id = $1 returning 1`, [caro])).length, 0);
});

test('asistente: quince explicaciones por día y por persona', async () => {
  const usar = async (quien) => (await como(quien, 'select public.usar_asistente() r'))[0].r;
  for (let i = 14; i >= 0; i--) assert.equal(await usar(ana), i);
  assert.equal(await usar(ana), null);
  assert.equal(await usar(ana), null);
  assert.equal(await usar(beto), 14);
  await db.exec('update privado.asistente_uso set dia = dia - 1');
  assert.equal(await usar(ana), 14); // al otro día se renueva
  await rechaza(como(ana, 'delete from privado.asistente_uso'), '42501');
  await rechaza(como(null, 'select public.usar_asistente()'), '42501');
});
test('todas las tablas tienen seguridad por filas', async () => {
  const r = await db.query(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
  );
  assert.deepEqual(r.rows, []);
});

test('una copia exportada de la app', { skip: !process.env.COPIA && 'sin COPIA' }, async () => {
  for (const t of JSON.parse(readFileSync(process.env.COPIA, 'utf8')).trips) {
    const v = { ...t, id: randomUUID() };
    assert.equal((await guardar(ana, v.id, 0, v)).guardado, true);
    assert.deepEqual((await leer(ana, v.id)).viaje, v);
  }
});

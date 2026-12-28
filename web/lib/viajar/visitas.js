/* Lugares para visitar en cada ciudad: se cargan antes de viajar con nombre, dirección y ubicación exactos, y después
   sirven con un toque para «Cómo llegar», el metro, el mapa, el itinerario y la pantalla Hoy.
   Viven en t.lugares: { id, c: ciudad, nombre, direccion, pos: {lat, lon}, clase, nota, hecho }. */
import { cityList } from './calculos';
import { geocode } from './clima';
import { misma } from './conexiones';
import { confirmar } from './dialogos';
import { deGoogle } from './enlace';
import { $, S, V, enc, h, save, trip, uid } from './estado';
import { addDays, fDate, fLong, hoy } from './fechas';
import { openForm } from './formularios';
import { diaSem } from './hospedaje';
import { paradasDe } from './inicio';
import { enKm, irA } from './llegar';
import { Lugares, lugYa } from './lugares';
import { Pasaje } from './pasaje';
import { A } from './registro';
import { kmEntre } from './ubicar';
import { globo, sinT, situacion } from './uso';
import { render } from './vistas';

const CLASES = [
  ['paseo', '📸', 'Paseo o mirador'],
  ['museo', '🏛️', 'Museo o monumento'],
  ['verde', '🌳', 'Parque, playa o cerro'],
  ['compras', '🛍️', 'Compras'],
  ['comida', '🍽️', 'Comida'],
  ['traslado', '🚉', 'Traslado (bus, tren, puerto, avión)'],
  ['otro', '📍', 'Otro'],
];
const RADIO = 1.5; // en grados: unos 150 km, para que entren las excursiones cercanas
const icono = (x) => (CLASES.find((y) => y[0] === x.clase) || CLASES.at(-1))[1];
const lugaresEn = (t, c) => (t.lugares || []).filter((x) => misma(x.c, c));
const lugar = (t, id) => (t.lugares || []).find((x) => x.id === id);
const agendado = (t, x) => t.items.find((i) => i.lug === x.id);
const conCiudad = (tx, c) => (sinT(tx).includes(sinT(c)) ? tx : [tx, c].filter(Boolean).join(', '));

/** El lugar cargado que se llama así, o que queda en esa dirección. Incluye las actividades del itinerario. */
function lugarDe(t, c, tx) {
  const b = sinT(tx),
    l = [
      ...lugaresEn(t, c),
      ...t.items
        .filter((i) => i.clase === 'actividad' && i.direccion && misma(i.ciudad, c))
        .map((i) => ({ nombre: i.nombre, direccion: i.direccion, pos: i.direccionPos })),
    ];
  return b ? l.find((x) => sinT(x.nombre) === b) || l.find((x) => x.direccion && sinT(x.direccion) === b) || null : null;
}
/** Lo mismo, como punto del mapa. Google encuentra mejor por dirección si tiene número, y si no por el nombre. */
const puntoDe = (x) => ({
  txt: x.nombre,
  lat: x.pos.lat,
  lon: x.pos.lon,
  google: /\d/.test((x.direccion || '').split(',')[0]) ? x.direccion : [x.nombre, x.direccion].filter(Boolean).join(', '),
});
const nombresEn = (t, c) => lugaresEn(t, c).map((x) => x.nombre);

/* ---- La lista en la ficha de la ciudad ---- */
const btnIr = (id, nombre) => `<button class="ir" data-a="visIr" data-id="${h(id)}" aria-label="Cómo llegar a ${h(nombre)}">🧭 Ir</button>`;
const cuandoTx = (i) => `${i.fecha ? diaSem(i.fecha) : 'sin día'}${i.hora ? ', ' + i.hora : ''}`;
// Primero lo que ya tiene día, después lo que falta decidir y al final lo visitado
const ordenados = (t, c) =>
  lugaresEn(t, c)
    .map((x, i) => [x.hecho ? '2' : '1' + ((agendado(t, x) || {}).fecha || '9') + ((agendado(t, x) || {}).hora || ''), i, x])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1])
    .map((x) => x[2]);
function fila(t, c, x) {
  const ab = V.vis === x.id,
    i = agendado(t, x),
    hs = t.items.find((y) => y.clase === 'hospedaje' && y.direccionPos && misma(y.ciudad, c)),
    km = x.pos && hs ? `a ${enKm(kmEntre(x.pos, hs.direccionPos))} del hospedaje` : '';
  return `<div class="visita${x.hecho ? ' hecho' : ''}"><div class="cab"><button class="fila" data-a="visVer" data-id="${x.id}" aria-expanded="${ab}"><span class="ico" aria-hidden="true">${x.hecho ? '✅' : icono(x)}</span><span class="grow"><b>${h(x.nombre)}</b><span class="mute small sub">${h([x.direccion || 'Sin dirección cargada', km].filter(Boolean).join(' · '))}</span>${i ? `<span class="small sub">🗓️ ${cuandoTx(i)}</span>` : ''}${x.pos ? '' : '<span class="alerta">⚠️ Falta ubicarlo en el mapa</span>'}</span></button>${btnIr(x.id, x.nombre)}</div>
    ${
      ab
        ? `<div class="mas">${x.nota ? `<div class="small">${h(x.nota)}</div>` : ''}<div class="row"><button data-a="visDia" data-id="${x.id}">🗓️ ${i ? 'Cambiar el día' : 'Sumar al itinerario'}</button><button data-a="visHecho" data-id="${x.id}">${x.hecho ? 'Todavía no fuimos' : '✓ Ya fuimos'}</button>${x.direccion ? `<button data-a="visCopiar" data-id="${x.id}">📋 Copiar dirección</button>` : ''}<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${enc(conCiudad([x.nombre, x.direccion].filter(Boolean).join(', '), c))}">Horarios y fotos en Google Maps ↗</a><button data-a="visEditar" data-id="${x.id}">Editar</button><button class="ghost danger" data-a="visBorrar" data-id="${x.id}">Borrar</button></div></div>`
        : ''
    }</div>`;
}
function visitarHtml(t, c) {
  const l = ordenados(t, c);
  return `<div class="card" data-bl="visitar"><div class="row"><h3 class="grow" style="margin:0">Lugares para visitar</h3><button class="${l.length ? '' : 'primary'}" data-a="visNuevo">+ Agregar lugar</button></div>${
    l.length
      ? l.map((x) => fila(t, c, x)).join('')
      : `<div class="small mute" style="margin-top:8px">Carguen antes de viajar lo que quieren conocer en ${h(c)}, con su nombre y su dirección. Después, con un toque, la app les dice cómo llegar.</div>`
  }</div>`;
}
const globoMapa = (x) => `<b>${h(x.nombre)}</b><br>${h(x.direccion || '')}<br>${btnIr(x.id, x.nombre)}`;
/** Para la pantalla Hoy, durante el viaje: lo que falta conocer en la ciudad donde están y todavía no tiene día. */
function bVisitar(t, s) {
  if (s.etapa !== 'durante' || s.enCurso || !s.ciudad) return '';
  const l = lugaresEn(t, s.ciudad).filter((x) => !x.hecho && !agendado(t, x));
  return l.length
    ? `<div class="card"><div class="eti">Para visitar en ${h(s.ciudad)}</div>${l
        .slice(0, 4)
        .map(
          (x) =>
            `<div class="cab"><button class="fila" data-a="visAbrir" data-id="${x.id}"><span class="ico" aria-hidden="true">${icono(x)}</span><span class="grow">${h(x.nombre)}</span></button>${btnIr(x.id, x.nombre)}</div>`,
        )
        .join(
          '',
        )}${l.length > 4 ? `<button class="fila" data-a="verCiudad" data-id="${h(s.ciudad)}" data-o="visitar"><span class="grow">Ver los ${l.length}</span><span class="mute">›</span></button>` : ''}</div>`
    : '';
}

/* ---- Cargar y editar ---- */
let turno = 0;
// Al elegir un lugar en el buscador se completan el nombre, la dirección y el tipo, sin pisar lo que escribieron
function autocompletar(f, x) {
  const el = f.elements,
    // sin ubicar, la dirección la escribieron a mano: se busca con ella, no se la cambia
    tocado = new Set(x ? ['nombre', 'clase', ...(x.direccion && !x.pos ? ['direccion'] : [])] : []),
    poner = (k, v) => {
      if (!v || tocado.has(k)) return;
      el[k].value = v;
      el[k].classList.add('auto');
    },
    avisoDir = (tx) => {
      const e = f.querySelector('#visDir');
      if (e) e.textContent = tx;
    },
    revisarDir = () => {
      const x = el.direccion.value;
      avisoDir(
        !x || /\d|s\/n/i.test(x.split(',')[0])
          ? ''
          : el.clase.value === 'verde'
            ? 'No tiene calle y número: la app usa su ubicación en el mapa.'
            : 'No figura el número. Si lo saben, pueden agregarlo.',
      );
    };
  f.addEventListener('input', (e) => {
    if (!e.target.name || e.target.name === 'busca') return;
    if (e.target.name !== 'nota' && (deGoogle(e.target.value) || {}).enlace) {
      // pegaron el enlace en otro campo: va al buscador, que lo abre
      el.busca.value = e.target.value;
      e.target.value = '';
      tocado.delete(e.target.name);
      el.busca.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
      return;
    }
    e.target.classList.remove('auto');
    if (e.target.value.trim()) tocado.add(e.target.name);
    else tocado.delete(e.target.name);
    if (e.target.name === 'direccion') avisoDir('');
  });
  // La dirección sirve para ubicarlo aunque no hayan usado el buscador
  el.direccion.addEventListener('change', () => {
    const b = f.querySelector('.lug'),
      tx = el.direccion.value.trim();
    if (tx.length < 5 || b.dataset.pos || (el.busca.value.trim() && el.busca.value.trim() !== b.dataset.buscado)) return;
    el.busca.value = [el.nombre.value.trim(), tx].filter(Boolean).join(', ');
    lugYa(b);
  });
  f.addEventListener('lugarsin', (e) => {
    poner('nombre', e.detail.nom);
    poner('direccion', e.detail.dir);
    avisoDir('');
  });
  f.addEventListener('lugar', async (e) => {
    const p = e.detail,
      n = ++turno;
    if (!p.nom && p.dir && el.nombre.classList.contains('auto')) el.nombre.value = ''; // era el de otro lugar
    poner('nombre', p.nom);
    poner('clase', p.clase);
    if (!p.nom && !p.dir && !p.lejos && el.direccion.value.trim()) return; // solo corrieron el punto en el mapa
    if (p.dir && p.calle) {
      poner('direccion', p.dir);
      return revisarDir();
    }
    if (tocado.has('direccion')) return;
    avisoDir('Buscando la dirección…');
    const { dir, cercana } = await Lugares.detalle(p).catch(() => ({}));
    if (n !== turno || !f.isConnected) return;
    if (cercana && x && x.pos && x.direccion && kmEntre(x.pos, p) < 0.5) return avisoDir(''); // es el mismo: ya tiene una mejor
    poner('direccion', dir || p.dir);
    if (!cercana) return revisarDir();
    avisoDir(`El enlace no trae la calle. La más cercana al punto es ${cercana}. Si es otra, cópienla de Google Maps. `);
    const s = document.createElement('button');
    s.type = 'button';
    s.textContent = `Agregar ${cercana}`;
    s.onclick = () => {
      el.direccion.value = [cercana, el.direccion.value].filter(Boolean).join(', ');
      avisoDir('');
      el.direccion.focus();
    };
    f.querySelector('#visDir').append(s);
  });
}
// Lo guardaron sin marcarlo en el mapa: se busca igual, y si aparece sin dudas queda ubicado
async function ubicarSolo(viaje, id) {
  const buscarlo = () => ((S.trips.find((t) => t.id === viaje) || {}).lugares || []).find((y) => y.id === id), // pudo cambiar mientras tanto
    x = buscarlo(),
    g = await geocode(Pasaje.canon(x.c)).catch(() => null),
    // primero las dos cosas juntas: con el nombre solo aparecen los de otras localidades
    textos = new Set([[x.nombre, x.direccion].filter(Boolean).join(', '), x.direccion, x.nombre].filter(Boolean));
  for (const tx of g ? textos : []) {
    const [p] = await Lugares.buscarMas(tx, g, RADIO).catch(() => []);
    if (!p || !p.seguro || p.aprox) continue;
    const dir = x.direccion || (await Lugares.direccion(p).catch(() => '')) || p.dir,
      y = buscarlo();
    if (!y || y.pos) return;
    Object.assign(y, { pos: { lat: p.lat, lon: p.lon }, direccion: y.direccion || dir });
    if (y.clase === 'paseo' && p.clase !== 'otro') y.clase = p.clase; // «paseo» es lo que viene puesto
    save();
    render();
    globo(`📍 ${h(y.nombre)} quedó marcado en el mapa.`);
    return;
  }
  const y = buscarlo();
  if (y && !y.pos) globo(`No encontré ${h(y.nombre)} en el mapa: en «Editar» pueden marcarlo.`);
}
function lugarForm(t, c, x) {
  openForm(
    x ? 'Editar lugar' : `Nuevo lugar en ${c}`,
    [
      {
        k: 'busca',
        type: 'lugar',
        ciudad: c,
        radio: RADIO,
        l: x
          ? 'Si está mal ubicado, búsquenlo otra vez o peguen su enlace de Google Maps'
          : 'Escriban el nombre, o peguen el enlace o la dirección de Google Maps',
        ph: 'Ej. Museo Larco, o https://maps.app.goo.gl/…',
      },
      { k: 'nombre', l: 'Nombre exacto', req: 1, ph: 'Ej. Museo Larco' },
      { k: 'direccion', l: 'Dirección exacta', ph: 'Se completa sola al elegir el lugar' },
      { k: '_dir', type: 'html', html: '<div id="visDir" class="small mute" role="status"></div>' },
      { k: 'clase', l: 'Qué es', type: 'select', opts: CLASES.map(([k, i, l]) => [k, `${i} ${l}`]), def: 'paseo' },
      { k: 'nota', l: 'Notas (opcional)', type: 'textarea' },
    ],
    x ? { ...x, busca: x.pos ? x.nombre : '', buscaPos: x.pos } : {},
    ({ busca, buscaPos, ...o }, otro) => {
      const d = { ...o, pos: buscaPos },
        igual = lugaresEn(t, c).find((y) => y !== x && sinT(y.nombre) === sinT(d.nombre)),
        seguir = otro ? () => lugarForm(t, c) : null;
      if (igual) {
        const mismo = igual.pos && d.pos ? kmEntre(igual.pos, d.pos) < 0.15 : sinT(igual.direccion) === sinT(d.direccion);
        if (mismo && !x) {
          globo(`«${h(d.nombre)}» ya estaba en la lista.`);
          return seguir;
        }
        const calle = d.direccion.split(',')[0]; // dos sucursales: el nombre tiene que distinguirlas
        if (calle) d.nombre += ` (${calle})`;
      }
      if (x) {
        const i = agendado(t, x);
        if (i) Object.assign(i, { direccion: d.direccion, direccionPos: d.pos }, i.nombre === x.nombre ? { nombre: d.nombre } : {});
        Object.assign(x, d);
        if (!d.pos) ubicarSolo(t.id, x.id);
      } else {
        const n = { id: uid(), c, ...d };
        t.lugares = [...(t.lugares || []), n];
        globo(`✓ ${h(d.nombre)} quedó en la lista.${d.pos ? '' : ' Lo busco en el mapa…'}`);
        if (!d.pos) ubicarSolo(t.id, n.id);
      }
      return seguir;
    },
    '',
    x ? '' : 'Guardar y sumar otro',
  );
  autocompletar($('#dlg form'), x);
  if (!x) $('#lug-busca').focus();
  else if (!x.pos) {
    // quedó sin ubicar: se busca al abrirlo, y con guardar ya queda marcado
    $('#lug-busca').value = [x.nombre, x.direccion].filter(Boolean).join(', ');
    lugYa($('#dlg .lug'));
  }
}

/* ---- Pasarlo al itinerario ---- */
function diasEn(t, c) {
  const s = new Set();
  for (const p of paradasDe(t).filter((y) => misma(y.ciudad, c))) {
    const fin = p.b || p.a;
    for (let d = p.a || p.b, n = 0; d && d <= fin && n < 40; d = addDays(d, 1), n++) s.add(d);
  }
  return [...s].sort();
}
function diaForm(t, x) {
  const i = agendado(t, x),
    ds = diasEn(t, x.c),
    sacar = i && !i.opciones.length && i.estado === 'idea';
  if (i && i.fecha && ds.length && !ds.includes(i.fecha)) ds.push(i.fecha);
  openForm(
    `¿Cuándo van a ${x.nombre}?`,
    [
      ds.length
        ? {
            k: 'fecha',
            l: `Los días que están en ${h(x.c)}`,
            type: 'select',
            opts: [...ds.sort().map((d) => [d, fLong(d)]), ...(sacar ? [['', 'Sacarlo del itinerario']] : [])],
          }
        : { k: 'fecha', l: 'Día', type: 'date', req: 1 },
      { k: 'hora', l: 'Hora (opcional)', type: 'time' },
    ],
    { fecha: (i && i.fecha) || ds.find((d) => d >= hoy() && d > ds[0]) || ds[0] || t.desde || '', hora: i ? i.hora : '' },
    (o) => {
      if (!o.fecha) {
        t.items = t.items.filter((y) => y !== i);
        globo('Salió del itinerario. Sigue en la lista de lugares.');
        return;
      }
      if (i) Object.assign(i, o);
      else
        t.items.push({
          id: uid(),
          clase: 'actividad',
          lug: x.id,
          nombre: x.nombre,
          ciudad: x.c,
          direccion: x.direccion,
          direccionPos: x.pos,
          estado: 'idea',
          porPersona: true,
          notas: x.nota || '',
          opciones: [],
          elegida: null,
          ...o,
        });
      globo(
        `✓ En el itinerario: ${fDate(o.fecha, { weekday: 'long', day: 'numeric', month: 'long' })}${o.hora ? ' a las ' + o.hora : ''}.`,
      );
    },
  );
}
// Para calcular el viaje: el día que tienen previsto ir, saliendo una hora antes de la hora anotada
function cuandoVa(t, i) {
  if (!i || !i.fecha || (situacion(t).etapa === 'durante' && i.fecha <= hoy())) return '';
  const hh = i.hora ? +i.hora.slice(0, 2) - 1 : 10;
  return `${i.fecha}T${hh < 0 ? i.hora : String(hh).padStart(2, '0') + (i.hora ? i.hora.slice(2) : ':00')}`;
}

const A_VIS = {
  visNuevo() {
    lugarForm(trip(), V.city);
    return false;
  },
  visEditar(d) {
    const t = trip(),
      x = lugar(t, d.id);
    lugarForm(t, x.c, x);
    return false;
  },
  visVer(d) {
    V.vis = V.vis === d.id ? null : d.id;
  },
  visAbrir(d) {
    const x = lugar(trip(), d.id);
    V.vis = x.id;
    return A.verCiudad({ id: x.c, o: 'visitar' });
  },
  // Sirve para un lugar de la lista y para una actividad del itinerario
  visIr(d) {
    const t = trip(),
      i = t.items.find((y) => y.id === d.id),
      x = lugar(t, d.id) || i;
    if (!x) return false;
    const c = x.c || x.ciudad;
    if ($('#dlg').open) $('#dlg').close();
    irA(t, cityList(t).find((y) => misma(y, c)) || c, x.nombre, cuandoVa(t, i || agendado(t, x)));
    return false;
  },
  visDia(d) {
    const t = trip();
    diaForm(t, lugar(t, d.id));
    return false;
  },
  visHecho(d) {
    const x = lugar(trip(), d.id);
    if (x.hecho) delete x.hecho;
    else x.hecho = true;
    V.vis = null;
  },
  visCopiar(d) {
    const x = lugar(trip(), d.id);
    navigator.clipboard.writeText(conCiudad(x.direccion, x.c)).then(
      () => globo('✓ Dirección copiada: péguenla en Uber o muéstrensela a quien maneja.'),
      () => globo(h(conCiudad(x.direccion, x.c))),
    );
    return false;
  },
  visBorrar(d) {
    const t = trip(),
      x = lugar(t, d.id);
    confirmar({
      titulo: `¿Borrar «${x.nombre}»?`,
      texto: agendado(t, x) ? 'Se quita de esta lista. En el itinerario queda anotado.' : 'Se quita de la lista de lugares para visitar.',
      aceptar: 'Borrar',
      peligro: true,
    }).then((si) => {
      if (!si) return;
      t.lugares = t.lugares.filter((y) => y.id !== x.id);
      save();
      render();
    });
    return false;
  },
};

export { A_VIS, bVisitar, btnIr, globoMapa, icono, lugarDe, lugaresEn, nombresEn, puntoDe, visitarHtml };

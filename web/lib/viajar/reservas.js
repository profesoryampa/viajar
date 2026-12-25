/* Datos de cada reserva: código de la aerolínea, código de la agencia, con qué apellido se entra y qué hacer si no funciona.
   Todo queda en el dispositivo y se ve sin internet. */
import { item } from './acciones';
import { sorted } from './calculos';
import { URBANO } from './conexiones';
import { Equipaje } from './consejos';
import { avisar } from './dialogos';
import { Docs } from './docs';
import { $, enc, h, save, trip, uid } from './estado';
import { fDate, fmt, hoy } from './fechas';
import { openForm } from './formularios';
import { ventana } from './inicio';
import { Pasaje } from './pasaje';
import { resGuardarArch, sepAbrir, sepFaltan, sepPrecio, varios } from './pasajeros';
import { docBtn } from './uso';
import { itemTitle } from './vistas';

const WEB_RES = {
  JetSMART: 'https://jetsmart.com/ar/es/minisitios/administra-tu-vuelo',
  LATAM: 'https://www.latamairlines.com/ar/es/mis-viajes',
  'Aerolíneas Argentinas': 'https://www.aerolineas.com.ar/',
  SKY: 'https://www.skyairline.com/es/argentina',
};
const AGENCIA = {
  Almundo: { web: 'https://almundo.com.ar/diy/user/reservations', tel: '0810-220-1309', hs: 'lunes a viernes de 10 a 21' },
};
const agDe = (it) => AGENCIA[it.agNom] || (/almundo/i.test(it.agNom || '') ? AGENCIA.Almundo : null);
const faltaCod = (it) =>
  it.clase === 'tramo' && it.tipo === 'avion' && (it.sep ? sepFaltan(it).length > 0 : !it.codigo) && it.estado !== 'idea';
const aeroDe = (it) => (it.clase === 'tramo' && it.tipo === 'avion' ? Equipaje.de(it) : null);
const copiable = (eti, v, cls = '') =>
  `<div class="cod ${cls}"><span>${eti}</span><b>${h(v)}</b><button data-a="codCopiar" data-v="${h(v)}" aria-label="Copiar ${h(v)}">📋 Copiar</button></div>`;
function resHtml(it) {
  if (!it.sep) return resUno(it);
  return `<div class="resv">${it.sep
    .map(
      (
        s,
      ) => `<div class="resP"><div class="row"><b class="grow">👤 ${h(s.id)}</b>${s.precio != null ? `<span class="small mute">${fmt(s.precio, s.moneda)}</span>` : ''}</div>
    ${s.codigo || s.agNom || s.agCod || s.apellido ? resUno({ ...it, sep: null, apellido: '', agNom: '', agCod: '', agOjo: false, ...s, id: it.id }, s.id) : `<div class="small ${it.estado === 'idea' ? 'mute' : 'neg'}">${it.estado === 'idea' ? '' : '⚠️ '}Falta su número de reserva</div>`}</div>`,
    )
    .join('')}
    <div class="row"><button class="${faltaCod(it) ? 'primary' : 'ghost'}" data-a="codEdit" data-id="${it.id}">${faltaCod(it) ? 'Completar las reservas' : 'Cambiar las reservas'}</button></div></div>`;
}
// Los datos de una reserva; quien: su dueño, si compraron por separado
function resUno(it, quien) {
  const a = aeroDe(it),
    ag = agDe(it),
    vuelo = it.clase === 'tramo' && it.tipo === 'avion',
    w = a && (WEB_RES[a.n] || 'https://www.google.com/search?q=' + enc(a.n + ' administrar mi reserva'));
  if (!it.codigo && !it.agCod && !it.agNom && !it.apellido)
    return faltaCod(it)
      ? `<div class="cod falta"><span class="grow"><b>⚠️ Falta el número de reserva</b>Lo piden para el check-in, los cambios y cualquier trámite.</span><button class="primary" data-a="codEdit" data-id="${it.id}">Cargarlo</button></div>`
      : it.clase === 'tramo' && !quien && it.estado !== 'idea' && varios(trip())
        ? `<div class="row small"><button class="ghost" data-a="sepSi" data-id="${it.id}">👥 Compramos por separado</button></div>`
        : '';
  return `<div class="resv">${it.agOjo ? `<div class="alerta">⚠️ ${h(it.agNom || 'La agencia')} marcó esta reserva como «Requiere atención»: entren a su web y vean qué piden. <button class="ghost" data-a="agListo" data-id="${it.id}" data-v="${h(quien || '')}">Ya lo vi</button></div>` : ''}
    ${it.codigo ? copiable(vuelo ? `Código de ${a ? h(a.n) : 'la aerolínea'}<small>Para la web, el check-in y el aeropuerto</small>` : 'Número de reserva', it.codigo) : vuelo ? `<div class="neg small">⚠️ Falta el código de la aerolínea: con el de la agencia no se hace el check-in.</div>` : ''}
    ${it.apellido ? copiable('Apellido para entrar', it.apellido, 'chico') : ''}
    ${it.agCod ? copiable(`Código de ${h(it.agNom || 'la agencia')}<small>Solo para trámites con la agencia</small>`, it.agCod, 'chico') : it.agNom ? `<div class="small">Comprado en <b>${h(it.agNom)}</b></div>` : ''}
    <div class="row codA">${w ? `<a class="btn" target="_blank" rel="noopener" href="${h(w)}">Ver en ${h(a.n)} ↗</a>` : ''}${ag ? `<a class="btn" target="_blank" rel="noopener" href="${h(ag.web)}">Ver en ${h(it.agNom)} ↗</a>` : ''}${quien ? '' : `<button class="ghost" data-a="codEdit" data-id="${it.id}">Cambiar</button>${it.clase === 'tramo' && varios(trip()) ? `<button class="ghost" data-a="sepSi" data-id="${it.id}">👥 Compramos por separado</button>` : ''}`}</div>
    ${
      vuelo && it.codigo
        ? `<details class="small ayuRes"><summary>¿La web no reconoce el código?</summary><ul>
      <li>Usen «Administra tu viaje», no «Check-in», que recién abre unos días antes del vuelo.</li>
      <li>Pongan el apellido <b>tal como se cargó al comprar</b>. Si son dos, prueben con los dos, juntos y sin espacio, y sin tildes.</li>
      <li>${it.agNom ? 'No usen su correo: al comprar por agencia, el que figura puede ser el de ella.' : 'Si piden el correo, es el de quien compró.'}</li>
      <li>Copien el código con el botón, para no confundir la O con el 0, y prueben en una ventana de incógnito o más tarde.</li>
      ${it.agNom ? `<li>Si sigue sin aparecer, pidan a <b>${h(it.agNom)}</b> que confirme que el pasaje sigue emitido y con qué código${it.agCod ? `. Den el número ${h(it.agCod)}` : ''}.${ag ? ` Atención al cliente: <b>${ag.tel}</b>, ${ag.hs}. Llamen antes de viajar: los 0810 no suelen andar desde el exterior.` : ''}</li>` : '<li>Si sigue sin aparecer, consulten a la aerolínea antes de la fecha del vuelo.</li>'}</ul></details>`
        : ''
    }</div>`;
}
/* ---- Mis reservas: todo junto ---- */
const conReserva = (t) =>
  sorted(t.items).filter(
    (x) =>
      (x.clase === 'hospedaje' || (x.clase === 'tramo' && !URBANO.includes(x.tipo))) &&
      (x.sep || x.codigo || x.agCod || x.agNom || faltaCod(x) || Docs.de(x.id).length),
  );
function reservasVer(t) {
  const f = hoy(),
    l = conReserva(t),
    pas = (x) => x.fecha && (x.fechaFin || x.fecha) < f,
    v = [...l.filter((x) => !pas(x)), ...l.filter(pas)];
  ventana(
    '🎟️ Mis reservas',
    v.length
      ? v
          .map(
            (
              it,
            ) => `<div class="unaRes"><div class="small mute">${it.fecha ? fDate(it.fecha, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Sin fecha'}${it.hora ? ' · ' + it.hora : ''}${pas(it) ? ' · ya pasó' : ''}</div><div class="ptit"><b>${itemTitle(it)}</b></div>${it.notas ? `<div class="small mute">${h(it.notas)}</div>` : ''}${resHtml(it)}
      <div class="row">${Docs.de(it.id).map(docBtn).join('')}</div></div>`,
          )
          .join('') +
          '<p class="small mute">Esto se ve sin internet. No compartan los códigos: con el código y el apellido se puede entrar a la reserva.</p>'
      : '<p class="mute">Todavía no hay reservas cargadas. Cárguenlas desde cada vuelo u hospedaje, en Itinerario.</p>',
  );
}
const btnReservas = (t) => {
  const l = conReserva(t),
    n = l.filter((x) => x.codigo || x.agCod).length;
  return l.length
    ? `<button class="card fila btnRes" data-a="reservas"><span class="ico">🎟️</span><span class="grow"><b>Mis reservas</b><span class="mute small sub">${n ? `${n} con código a mano` : 'Falta cargar los códigos'}</span></span><span class="mute">›</span></button>`
    : '';
};
/* ---- Cargar los datos, a mano o desde el PDF ---- */
let resArch = [];
const tomarResArch = () => {
  const fs = resArch;
  resArch = [];
  return fs;
};
const ponerRes = (el, r) => {
  const v = { codigo: r.codigo, agNom: r.agNom, agCod: r.agCod },
    ok = [];
  for (const [k, x] of Object.entries(v))
    if (x && el[k]) {
      el[k].value = x;
      el[k].classList.add('auto');
      ok.push({ codigo: 'código de la aerolínea', agNom: 'agencia', agCod: 'código de la agencia' }[k]);
    }
  if (el.agOjo && r.agOjo) el.agOjo.checked = true;
  return ok;
};
async function resLeer(f, i = '') {
  const box = $('#resMsg' + i);
  if (!f || !box) return;
  const vivo = () => box.isConnected && $('#dlg').open;
  box.textContent = 'Leyendo…';
  try {
    const r = await Pasaje.leer(f, trip().desde || hoy(), (p) => {
      if (vivo()) box.textContent = `Leyendo… ${p}%`;
    });
    if (!vivo()) return;
    resArch = [...resArch, { f, i }];
    const el = $('#dlg form').elements,
      ok = ponerRes({ codigo: el['codigo' + i], agNom: el['agNom' + i], agCod: el['agCod' + i], agOjo: el['agOjo' + i] }, r);
    let ojo = '';
    if (i !== '') {
      const pr = el['precio' + i],
        ag = $('#sepAg' + i);
      if (ag && (r.agNom || r.agCod)) ag.open = true;
      if (r.precio != null && !pr.value) {
        pr.value = r.precio;
        pr.classList.add('auto');
        if (r.moneda) el['moneda' + i].value = r.moneda;
        ok.push('precio');
      }
      for (let j = 0; el['codigo' + j]; j++)
        if (String(j) !== String(i) && r.codigo && el['codigo' + j].value.trim().toUpperCase() === r.codigo)
          ojo = ' <span class="neg">Es el mismo código que ya tiene la otra persona: revisen si subieron el archivo correcto.</span>';
    }
    box.innerHTML = ok.length
      ? `<b>Encontré: ${ok.join(', ')}.</b> Revisalo antes de guardar. El archivo queda guardado con el pasaje.`
      : 'No encontré códigos en ese archivo: cargalos a mano. Igual queda guardado con el pasaje.';
    box.innerHTML += ojo;
  } catch (e) {
    if (vivo())
      box.textContent =
        e.message === 'sin-texto'
          ? 'Ese PDF es una imagen y no lo puedo leer: subí una captura de pantalla.'
          : 'No pude leerlo. La primera vez hace falta internet.';
  }
}
const A_RES = {
  reservas() {
    reservasVer(trip());
    return false;
  },
  agListo(d, b) {
    const it = item(d.id);
    delete ((it.sep || []).find((s) => s.id === d.v) || it).agOjo;
    if ($('#vent')) {
      b.closest('.alerta').remove();
      save();
      return false;
    }
  },
  codCopiar(d, b) {
    navigator.clipboard
      .writeText(d.v)
      .then(() => {
        b.textContent = '✓ Copiado';
        setTimeout(() => {
          b.textContent = '📋 Copiar';
        }, 2500);
      })
      .catch(() => avisar('No pude copiarlo', { texto: 'Mantené apretado el número para copiarlo a mano.' }));
    return false;
  },
  resFoto(d) {
    const x = $('#resFile');
    x.dataset.i = d.i || '';
    x.click();
    return false;
  },
  codEdit(d) {
    const it = item(d.id);
    it.sep ? sepAbrir(it) : resUna(it);
    return false;
  },
};
function resUna(it, def = it) {
  const a = aeroDe(it),
    vuelo = it.clase === 'tramo' && it.tipo === 'avion';
  resArch = [];
  openForm(
    it.clase === 'tramo' ? `Reserva ${it.origen} → ${it.destino}` : `Reserva en ${it.ciudad}`,
    [
      {
        k: 'codigo',
        l: vuelo ? `Código de ${a ? h(a.n) : 'la aerolínea'}` : 'Número de reserva',
        ph: a && a.n === 'LATAM' ? 'Orden (LA…) o código de 6 letras y números' : 'Ej. AB12CD',
      },
      ...(it.clase === 'tramo' ? [{ k: 'apellido', l: 'Apellido, igual que en el pasaje', ph: 'El de cualquiera de los pasajeros' }] : []),
      { k: 'agNom', l: 'Agencia (si no lo compraron directo)', ph: 'Ej. Almundo', half: 1 },
      { k: 'agCod', l: 'Código de la agencia', half: 1 },
      { k: 'agOjo', l: 'La agencia la marca como «Requiere atención»', type: 'checkbox' },
    ],
    def,
    (o) => {
      const sp = it.sep && !it.opciones.length && sepPrecio(trip(), it);
      if (sp) {
        const x = { id: uid(), proveedor: sp.o.proveedor || 'Pagado', precio: sp.monto, moneda: sp.moneda, link: '', nota: '' };
        it.opciones.push(x);
        it.elegida = x.id;
        it.porPersona = false;
      } // el total no se pierde
      delete it.sep;
      Object.assign(it, o);
      it.codigo = o.codigo.toUpperCase();
      if (!o.agOjo) delete it.agOjo;
      resGuardarArch(it);
    },
    `${it.clase === 'tramo' && varios(trip()) ? `<p style="margin-top:0"><button type="button" data-a="sepSi" data-id="${it.id}">👥 Compramos por separado</button></p>` : ''}<div class="scan"><button type="button" class="primary" data-a="resFoto">📄 Completar con el PDF o una captura</button><input type="file" id="resFile" data-c="resFile" accept="image/*,application/pdf" hidden><div id="resMsg" class="small" role="status"></div></div>${vuelo ? '<p class="small mute">El código no es el número de vuelo. En las agencias suele figurar como «código de check-in». Si son dos, sepárenlos con una barra.</p>' : ''}`,
  );
}
const C_RES = {
  resFile(el) {
    const f = el.files[0];
    el.value = '';
    if (f) resLeer(f, el.dataset.i || '');
  },
};

export { A_RES, C_RES, aeroDe, agDe, btnReservas, faltaCod, resHtml, resUna, tomarResArch };

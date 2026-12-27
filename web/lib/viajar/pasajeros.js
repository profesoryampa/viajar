/* Mismo viaje, comprado por separado: código, apellido, agencia y precio de cada persona. También check-in y tarjeta de embarque de cada uno.
   it.sep=[{id:'Javi',codigo,apellido,agNom,agCod,agOjo,precio,moneda}] · it.chk=['Javi'] · los archivos llevan q:'Javi' */
import { item } from './acciones';
import { conv } from './cotizaciones';
import { confirmar } from './dialogos';
import { Docs } from './docs';
import { MONEDAS, S, h, trip } from './estado';
import { openForm } from './formularios';
import { ventana } from './inicio';
import { aeroDe, resUna, tomarResArch } from './reservas';
import { globo } from './uso';
import { render } from './vistas';

const varios = (t) => !!t && t.viajeros.length > 1;
const nombres = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1]);
const sepFaltan = (it, k = 'codigo') => (it.sep || []).filter((s) => (k === 'precio' ? s.precio == null : !s[k])).map((s) => s.id);
const codTx = (it) =>
  it.sep
    ? it.sep
        .filter((s) => s.codigo)
        .map((s) => `${s.id} ${s.codigo}`)
        .join(' · ')
    : it.codigo || '';
const faltaCodTx = (it) => (it.sep ? `Falta el código de ${nombres(sepFaltan(it))}` : 'Falta el número de reserva');
// El resto de la app mira it.codigo: se mantiene al día con los de todos
function sepEspejo(it) {
  it.codigo = it.sep
    .map((s) => s.codigo)
    .filter(Boolean)
    .join(' / ');
  ['apellido', 'agNom', 'agCod', 'agOjo'].forEach((k) => delete it[k]);
}
// Con el precio de todos manda la suma; si falta alguno, solo se usa cuando no hay otro precio cargado
function sepPrecio(t, it) {
  const l = (it.sep || []).filter((s) => s.precio != null);
  if (!l.length || (l.length < it.sep.length && it.opciones.length)) return null;
  const mon = l.every((s) => s.moneda === l[0].moneda) ? l[0].moneda : t.moneda,
    cs = l.map((s) => conv(s.precio, s.moneda, mon)),
    bs = l.map((s) => conv(s.precio, s.moneda, t.moneda)),
    sum = (a) => (a.includes(null) ? null : a.reduce((x, y) => x + y, 0));
  if (sum(cs) == null) return null;
  const o = it.opciones.find((o) => o.id === it.elegida) ||
    it.opciones[0] || { id: 'sep', proveedor: (aeroDe(it) || {}).n || '', precio: sum(cs), moneda: mon };
  return { o, monto: sum(cs), moneda: mon, base: sum(bs), est: false, sep: true };
}
/* ---- Check-in de cada uno ---- */
const chkOk = (it, v) => !!it.checkinHecho || (it.chk || []).includes(v);
const chkFaltan = (t, it) => (varios(t) ? t.viajeros.filter((v) => !chkOk(it, v)) : []);
const chkQuien = (t, it) =>
  `<div class="chips fq"><span class="small mute">¿Quién ya lo hizo?</span>${t.viajeros
    .map((v) => {
      const s = chkOk(it, v);
      return `<button data-a="chkUno" data-id="${it.id}" data-t="${t.id}" data-v="${h(v)}" class="${s ? 'on' : ''}" aria-pressed="${s}">${s ? '✓ ' : ''}${h(v)}</button>`;
    })
    .join('')}</div>`;
/* ---- De quién es cada archivo ---- */
const docChips = (t, x) =>
  `<div class="chips fq"><span class="small mute">¿De quién es?</span>${[...t.viajeros, ''].map((v) => `<button data-a="docDe" data-id="${x.id}" data-v="${h(v)}" class="${(x.q || '') === v ? 'on' : ''}" aria-pressed="${(x.q || '') === v}">${v ? h(v) : t.viajeros.length === 2 ? 'De los dos' : 'De todos'}</button>`).join('')}</div>`;
const conDuenio = (t, it) => varios(t) && !!it && it.clase === 'tramo';
function docPreguntar(t, l) {
  ventana(
    '¿De quién es?',
    l.map((x) => `<div class="unaRes"><b>${h(x.nombre)}</b>${docChips(t, x)}</div>`).join('') +
      '<div class="row" style="margin-top:12px"><button class="primary" data-a="close">Listo</button></div>',
  );
}
/* ---- Formulario por persona ---- */
const SEP_K = ['codigo', 'apellido', 'agNom', 'agCod', 'agOjo', 'precio', 'moneda'];
const sepVacio = (t, v) => ({ id: v, codigo: '', apellido: '', agNom: '', agCod: '', precio: null, moneda: t.moneda });
function sepForm(it, l) {
  const t = trip(),
    a = aeroDe(it),
    vuelo = it.tipo === 'avion',
    mon = Object.keys(MONEDAS).map((m) => [m, m]),
    vals = {},
    fs = [];
  tomarResArch();
  l.forEach((s, i) => {
    SEP_K.forEach((k) => (vals[k + i] = s[k]));
    fs.push(
      {
        type: 'html',
        html: `<div class="sepP"><div class="row"><h3 class="grow">${h(s.id)}</h3><button type="button" data-a="resFoto" data-i="${i}">📄 Completar con su PDF o captura</button></div><div id="resMsg${i}" class="small" role="status"></div>`,
      },
      { k: 'codigo' + i, l: vuelo ? `Código de ${a ? h(a.n) : 'la aerolínea'}` : 'Número de reserva', ph: 'Ej. AB12CD', half: 1 },
      { k: 'apellido' + i, l: 'Apellido, igual que en el pasaje', half: 1 },
      { k: 'precio' + i, l: 'Precio que pagó (opcional)', type: 'number', half: 1 },
      { k: 'moneda' + i, l: 'Moneda', type: 'select', opts: mon, def: t.moneda, half: 1 },
      {
        type: 'html',
        html: `<details class="small" id="sepAg${i}" ${s.agNom || s.agCod ? 'open' : ''}><summary>Lo compró por una agencia</summary>`,
      },
      { k: 'agNom' + i, l: 'Agencia', ph: 'Ej. Almundo', half: 1 },
      { k: 'agCod' + i, l: 'Código de la agencia', half: 1 },
      { k: 'agOjo' + i, l: 'La agencia la marca como «Requiere atención»', type: 'checkbox' },
      { type: 'html', html: '</details></div>' },
    );
  });
  openForm(
    `Reservas ${it.origen} → ${it.destino}`,
    fs,
    vals,
    (o) => {
      it.sep = l.map((s, i) => {
        const r = { id: s.id };
        SEP_K.forEach((k) => {
          if (k !== 'agOjo' || o[k + i]) r[k] = o[k + i];
        });
        r.codigo = r.codigo.toUpperCase();
        return r;
      });
      sepEspejo(it);
      resGuardarArch(it, (i) => l[i].id);
    },
    `<p class="small mute" style="margin-top:0">El vuelo, los horarios y los traslados son los mismos: acá va solo lo que cambia. <button type="button" class="ghost" data-a="sepUnir" data-id="${it.id}">Es una sola reserva</button></p><input type="file" id="resFile" data-c="resFile" accept="image/*,application/pdf" hidden>`.replace(
      'El vuelo',
      vuelo ? 'El vuelo' : 'El viaje',
    ),
  );
}
function sepAbrir(it, de) {
  // de: a quién pertenecen los datos que ya estaban cargados
  const t = trip(),
    o = it.opciones.find((o) => o.id === it.elegida) || (it.opciones.length === 1 ? it.opciones[0] : null),
    pp = o && it.porPersona && !(it.estado === 'pagado' && it.cobro);
  const l = t.viajeros.map((v) => {
    const y = (it.sep || []).find((s) => s.id === v);
    if (y) return { ...y };
    const s = sepVacio(t, v);
    if (it.sep) return s;
    if (pp) {
      s.precio = o.precio;
      s.moneda = o.moneda;
    }
    if (v === de)
      ['codigo', 'apellido', 'agNom', 'agCod', 'agOjo'].forEach((k) => {
        if (it[k]) s[k] = it[k];
      });
    return s;
  });
  sepForm(it, l);
}
const resGuardarArch = (it, quien) => {
  const fs = tomarResArch();
  if (!fs.length) return;
  it.conDoc = true;
  (async () => {
    for (const { f, i } of fs) await Docs.agregar(it.id, f, quien ? quien(i) : '');
    render();
  })().catch(() => globo('No pude guardar el archivo.'));
};
// Si se corrige un nombre en «Editar viaje», lo suyo sigue siendo suyo
function renombrarViajeros(t, antes, ahora) {
  if (antes.length !== ahora.length) return;
  const m = {};
  antes.forEach((v, i) => {
    if (v !== ahora[i] && !ahora.includes(v) && !antes.includes(ahora[i])) m[v] = ahora[i];
  });
  if (!Object.keys(m).length) return;
  const n = (v) => m[v] || v;
  if (t.cel) t.cel = Object.fromEntries(Object.entries(t.cel).map(([v, c]) => [n(v), c]));
  for (const it of t.items) {
    if (it.sep)
      it.sep.forEach((s) => {
        s.id = n(s.id);
      });
    ['chk', 'fron'].forEach((k) => {
      if (it[k]) it[k] = it[k].map(n);
    });
    Docs.de(it.id).forEach((x) => {
      if (m[x.q]) Docs.duenio(x.id, m[x.q]).catch(() => {});
    });
  }
}
const A_SEP = {
  sepSi(d) {
    const it = item(d.id),
      t = trip();
    if (it.sep || (!it.codigo && !it.agCod && !it.agNom && !it.apellido)) {
      sepAbrir(it);
      return false;
    }
    ventana(
      '¿De quién es la reserva ya cargada?',
      `<p>${it.codigo ? `Código <b>${h(it.codigo)}</b>` : ''}${it.agNom ? ` ${it.codigo ? '· ' : ''}${h(it.agNom)}` : ''}</p><div class="row">${t.viajeros.map((v) => `<button class="primary" data-a="sepDe" data-id="${it.id}" data-v="${h(v)}">${h(v)}</button>`).join('')}</div><p class="small mute">Después cargan la otra. No se guarda nada hasta que toquen Guardar.</p>`,
    );
    return false;
  },
  sepDe(d) {
    sepAbrir(item(d.id), d.v);
    return false;
  },
  sepUnir(d) {
    const it = item(d.id);
    if (!it.sep) {
      resUna(it);
      return false;
    }
    const n = it.sep.filter((s) => s.codigo).length;
    const unir = () => resUna(it, it.sep.find((s) => s.codigo) || it.sep[0]);
    if (n > 1)
      confirmar({
        titulo: '¿Unir en una sola reserva?',
        texto: `Queda un solo código de reserva y se borran los otros ${n - 1}.`,
        aceptar: 'Unir reservas',
        peligro: true,
      }).then((si) => si && unir());
    else unir();
    return false;
  },
  chkUno(d) {
    const t = S.trips.find((x) => x.id === d.t),
      it = t.items.find((x) => x.id === d.id),
      s = new Set(t.viajeros.filter((v) => chkOk(it, v)));
    s.has(d.v) ? s.delete(d.v) : s.add(d.v);
    it.chk = t.viajeros.filter((v) => s.has(v));
    if (it.chk.length === t.viajeros.length) it.checkinHecho = true;
    else delete it.checkinHecho;
  },
  docDe(d, b) {
    Docs.duenio(d.id, d.v)
      .then(() => {
        b.closest('.chips')
          .querySelectorAll('button')
          .forEach((x) => {
            const s = x === b;
            x.classList.toggle('on', s);
            x.setAttribute('aria-pressed', s);
          });
        render();
      })
      .catch(() => globo('No pude guardarlo.'));
    return false;
  },
};

export {
  A_SEP,
  chkFaltan,
  chkQuien,
  codTx,
  conDuenio,
  docChips,
  docPreguntar,
  faltaCodTx,
  nombres,
  renombrarViajeros,
  resGuardarArch,
  sepAbrir,
  sepFaltan,
  sepPrecio,
  varios,
};

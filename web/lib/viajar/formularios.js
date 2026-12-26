import { abrirViaje } from './acciones';
import { $, MONEDAS, S, h, save, uidViaje } from './estado';
import { lugPos, lugarCampo } from './lugares';
import { renombrarViajeros } from './pasajeros';
import { rutaForm } from './recorrido';
import { render } from './vistas';

/* ============ Formularios ============ */
// Escalas: paradas técnicas dentro de un mismo tramo; no son paradas del recorrido
const escFila = (e = {}) =>
  `<div class="escr" data-cambio="${h(e.cambio || '')}"><div><label>Escala en</label><input data-e="ciudad" aria-label="Ciudad de la escala" value="${h(e.ciudad || '')}" placeholder="Ciudad"></div><div><label>Llega</label><input type="time" data-e="llega" aria-label="Hora de llegada a la escala" value="${h(e.llega || '')}"></div><div><label>Sale</label><input type="time" data-e="sale" aria-label="Hora de salida de la escala" value="${h(e.sale || '')}"></div><button type="button" class="ghost danger" data-a="escDel" title="Quitar escala" aria-label="Quitar escala">✕</button></div>`;
const escLeer = () =>
  [...document.querySelectorAll('#escs .escr')].map((r) => ({
    ...Object.fromEntries([...r.querySelectorAll('[data-e]')].map((x) => [x.dataset.e, x.value.trim()])),
    cambio: r.dataset.cambio,
  }));
const escPintar = (l) => {
  const c = $('#escs');
  if (c) {
    c.innerHTML = l.map(escFila).join('');
    c.querySelectorAll('input').forEach((x) => {
      if (x.value) x.classList.add('auto');
    });
  }
};
const espera = (e) => {
  if (!e.llega || !e.sale) return null;
  const m = (x) => +x.slice(0, 2) * 60 + +x.slice(3);
  return (m(e.sale) - m(e.llega) + 1440) % 1440;
};
const enHoras = (m) =>
  [Math.floor(m / 60) ? Math.floor(m / 60) + ' h' : '', m % 60 ? (m % 60) + ' min' : ''].filter(Boolean).join(' ') || '0 min';
const nEsc = (it) => (it.escalas || []).length;
const monOpts = Object.keys(MONEDAS).map((m) => [m, m]);
// `otro` agrega un segundo botón que guarda y avisa a onSave que quieren seguir cargando. Va después en el código para que Enter use «Guardar»
function openForm(title, fields, vals, onSave, top = '', otro = '') {
  const dlg = $('#dlg');
  const fld = (f) => {
    const v = vals[f.k] ?? f.def ?? '';
    if (f.type === 'checkbox') return `<label class="chk"><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}> ${f.l}</label>`;
    if (f.type === 'html') return f.html;
    if (f.type === 'escalas')
      return `<div><label>${f.l}</label><div id="escs">${(vals[f.k] || []).map(escFila).join('')}</div><button type="button" data-a="escAdd">+ Agregar escala</button></div>`;
    if (f.type === 'lugar') return lugarCampo(f, v, vals[f.k + 'Pos']);
    const inp =
      f.type === 'select'
        ? `<select name="${f.k}">${f.opts.map(([a, b]) => `<option value="${h(a)}" ${a === v ? 'selected' : ''}>${h(b)}</option>`).join('')}</select>`
        : f.type === 'textarea'
          ? `<textarea name="${f.k}" rows="2">${h(v)}</textarea>`
          : `<input name="${f.k}" type="${f.type || 'text'}" value="${h(v)}" ${f.req ? 'required' : ''} ${f.type === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} placeholder="${h(f.ph || '')}">`;
    return `<div><label>${f.l}</label>${inp}</div>`;
  };
  let html = '',
    i = 0;
  while (i < fields.length) {
    if (fields[i].half && fields[i + 1] && fields[i + 1].half) {
      html += `<div class="f2">${fld(fields[i])}${fld(fields[i + 1])}</div>`;
      i += 2;
    } else html += fld(fields[i++]);
  }
  dlg.innerHTML = `<form><h2>${h(title)}</h2>${top}${html}<div class="row" style="margin-top:16px;justify-content:flex-end"><button type="button" data-a="close">Cancelar</button><button class="primary">Guardar</button>${otro ? `<button name="_otro" value="1" style="order:-1">${otro}</button>` : ''}</div></form>`;
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const o = {},
      el = e.target.elements;
    fields.forEach((f) => {
      if (f.type === 'html') return;
      if (f.type === 'escalas') {
        o[f.k] = escLeer().filter((e) => e.ciudad);
        return;
      }
      const x = el[f.k];
      if (f.type === 'lugar') o[f.k + 'Pos'] = x.value.trim() ? lugPos(x.closest('.lug')) : null;
      o[f.k] = f.type === 'checkbox' ? x.checked : f.type === 'number' ? (x.value === '' ? null : +x.value) : x.value.trim();
    });
    const luego = onSave(o, !!e.submitter && e.submitter.name === '_otro');
    save();
    dlg.close();
    render();
    if (typeof luego === 'function') luego();
  };
  if (!dlg.open) dlg.showModal();
}
function tripForm(t) {
  openForm(
    t ? 'Editar viaje' : 'Nuevo viaje',
    [
      { k: 'nombre', l: 'Nombre del viaje', req: 1, ph: 'Ej. Norte en enero' },
      { k: 'desde', l: 'Desde', type: 'date', half: 1 },
      { k: 'hasta', l: 'Hasta', type: 'date', half: 1 },
      { k: 'viajeros', l: 'Viajeros (separados por coma)', ph: 'Ej. Javi, Caro, Tomi' },
      { k: 'presupuesto', l: 'Presupuesto total (con pasajes)', type: 'number', half: 1 },
      { k: 'moneda', l: 'Moneda del presupuesto', type: 'select', opts: monOpts, def: 'ARS', half: 1 },
      { k: 'presViaje', l: 'Para gastar durante el viaje (opcional)', type: 'number', ph: 'Si lo dejás vacío, se calcula solo' },
    ],
    t ? { ...t, viajeros: t.viajeros.join(', ') } : {},
    (o) => {
      o.viajeros = o.viajeros
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      o.presupuesto = o.presupuesto || 0;
      if (o.hasta && o.desde && o.hasta < o.desde) o.hasta = o.desde;
      if (t) {
        renombrarViajeros(t, t.viajeros, o.viajeros);
        Object.assign(t, o);
      } else {
        const n = { id: uidViaje(), items: [], gastos: [], ciudades: [], notasCiudad: {}, ...o };
        S.trips.push(n);
        abrirViaje(n.id, 'recorrido');
        return () => rutaForm(n);
      }
    },
  );
}

export { enHoras, escFila, escLeer, escPintar, espera, monOpts, nEsc, openForm, tripForm };

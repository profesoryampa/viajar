import { cheapest, cuando, nV, optMonto } from './calculos';
import { misma } from './conexiones';
import { Docs } from './docs';
import { $, CATS, ESTADOS, S, TIPOS, h, trip, uid } from './estado';
import { addDays, fDate, fmt, hoy, nDias } from './fechas';
import { escLeer, escPintar, monOpts, openForm } from './formularios';
import { MON_PAGO, formaOps, monPago } from './pagos';
import { Pasaje } from './pasaje';
import { sepPrecio } from './pasajeros';
import { dlgHosp, preguntaHosp } from './recorrido';
import { globo } from './uso';
import { render } from './vistas';

/* ============ Completar desde una captura ============ */
const scanBox = `<div class="scan" id="scan"><div class="row"><button type="button" class="primary" data-a="foto">📷 Completar con una captura o PDF</button>
  <span class="small mute grow">Subí la imagen o el PDF del pasaje, o pegá la imagen con Ctrl+V.</span></div>
  <input type="file" id="scanFile" data-c="foto" accept="image/*,application/pdf" hidden>
  <details class="small"><summary>O pegar el texto de la reserva</summary><textarea id="scanTxt" rows="3" placeholder="Copiá acá el texto del mail o de la web"></textarea><button type="button" data-a="leerTexto">Completar</button></details>
  <div id="scanMsg" class="small" role="status"></div></div>`;
let scanRes = null,
  scanArch = [],
  scanN = 0,
  scanTar = [],
  scanFijo = false,
  scanApt = ''; // scanFijo: el tramo viene del recorrido; scanTar: tarifas de la última captura leída
const scanRuta = () => {
  const e = $('#dlg form').elements;
  return scanFijo && e.origen && e.destino ? [e.origen.value, e.destino.value] : null;
};
async function scanFoto(file) {
  const box = $('#scan');
  if (!box || !file) return;
  const n = ++scanN,
    vivo = () => n === scanN && box.isConnected && $('#dlg').open,
    msg = box.querySelector('#scanMsg');
  msg.textContent = 'Preparando la lectura… (la primera vez tarda un poco más)';
  try {
    const r = await Pasaje.leer(
      file,
      trip().desde || hoy(),
      (p) => {
        if (vivo()) msg.textContent = `Leyendo la captura… ${p}%`;
      },
      scanRuta(),
    );
    if (vivo()) {
      scanArch.push(file);
      scanAplicar(r);
    }
  } catch (e) {
    if (vivo())
      msg.textContent =
        e.message === 'sin-texto'
          ? 'Ese PDF es una imagen y no lo puedo leer: subí una captura de pantalla.'
          : navigator.onLine
            ? 'No pude leer esa imagen. Probá con otra captura o pegá el texto de la reserva.'
            : 'Sin conexión: el lector necesita internet la primera vez. Podés pegar el texto de la reserva.';
  }
}
function scanAplicar(r) {
  const t = trip(),
    el = $('#dlg form').elements,
    ok = [],
    falta = [];
  $('#dlg')
    .querySelectorAll('.auto')
    .forEach((x) => x.classList.remove('auto'));
  const set = (names, v, l) => {
    const x = names.map((n) => el[n]).find(Boolean);
    if (!x) return;
    if (v == null || v === '') {
      if (l && !(x.value && (parte === 2 || /origen|destino/.test(x.name)))) falta.push(l);
      return;
    }
    x.value = v;
    x.classList.add('auto');
    if (l) ok.push(l);
  };
  // Un tramo del recorrido no cambia de ciudades por la captura: si no coinciden, se avisa
  let ojo = '',
    parte = 0;
  if (scanFijo && el.origen && r.origen && r.destino && !misma(el.origen.value, el.destino.value)) {
    // pasajes comprados por separado: cada captura es una parte del tramo
    const ya = escLeer().filter((e) => e.ciudad),
      i = ya.findIndex((e) => misma(e.ciudad, r.origen));
    if (misma(r.origen, el.origen.value) && !misma(r.destino, el.destino.value)) {
      parte = 1;
      escPintar([...r.escalas, { ciudad: r.destino, llega: r.horaFin || '', sale: '' }]);
      scanApt = r.aptD || '';
      ojo = `<div><b>Es la primera parte:</b> llega a ${h(r.destino)}, así que la puse como escala. Ahora cargá la captura de ${h(r.destino)} → ${h(el.destino.value)}.</div>`;
      r = { ...r, destino: el.destino.value, horaFin: '', fechaFin: '', escalas: null };
    } else if (i >= 0 && misma(r.destino, el.destino.value)) {
      parte = 2;
      ya[i].sale = r.hora || ya[i].sale;
      if (scanApt && r.aptO && scanApt !== r.aptO) ya[i].cambio = scanApt + ' → ' + r.aptO;
      escPintar([...ya.slice(0, i + 1), ...r.escalas]);
      const pr = el._precio,
        suma = pr && pr.value && r.precio != null && el._mon.value === r.moneda;
      ojo = `<div><b>Sumé la segunda parte</b>, desde ${h(r.origen)}.${suma ? ' El precio es la suma de los dos pasajes.' : ''}</div>`;
      const emp = el._prov && el._prov.value;
      r = {
        ...r,
        origen: el.origen.value,
        fecha: null,
        hora: null,
        escalas: null,
        tarifas: [],
        precio: suma ? +pr.value + r.precio : r.precio,
        empresa: emp && r.empresa && emp !== r.empresa ? emp + ' + ' + r.empresa : r.empresa || emp,
      };
    }
  }
  if (scanFijo && !parte) {
    const mal = [
      [el.origen, r.origen],
      [el.destino, r.destino],
    ].some(([x, v]) => x && x.value && v && !misma(x.value, v));
    if (mal)
      ojo = `<div class="neg"><b>¡Ojo!</b> La captura parece de ${h(r.origen || '?')} → ${h(r.destino || '?')}, y este tramo es ${h(el.origen.value)} → ${h(el.destino.value)}. Fijate si es el pasaje correcto.</div>`;
    r = { ...r, origen: el.origen ? el.origen.value : r.origen, destino: el.destino ? el.destino.value : r.destino };
  }
  set(['tipo'], r.tipo, 'medio');
  set(['origen'], r.origen, 'desde');
  set(['destino'], r.destino, 'hasta');
  set(['fecha'], r.fecha, 'fecha');
  set(['hora'], r.hora, 'hora');
  if (parte !== 2) set(['checkin'], r.checkin);
  set(['fechaFin'], r.fechaFin);
  set(['horaFin'], r.horaFin);
  if (r.escalas) {
    if (r.escalas.length) {
      escPintar(r.escalas);
      ok.push(r.escalas.length > 1 ? r.escalas.length + ' escalas' : 'escala');
    }
  }
  if (el.codigo && r.codigo) {
    const y = el.codigo.value.trim();
    if (!y.includes(r.codigo)) {
      el.codigo.value = parte === 2 && y ? y + ' / ' + r.codigo : r.codigo;
      el.codigo.classList.add('auto');
    }
    ok.push('número de reserva');
  }
  scanRes = r.agNom ? { agNom: r.agNom, agCod: r.agCod || '', ...(r.agOjo ? { agOjo: true } : {}) } : null;
  if (scanRes) ok.push('agencia');
  scanTar = r.tarifas || [];
  set(['_prov', 'proveedor'], r.empresa, 'empresa');
  set(['_precio', 'precio'], r.precio, 'precio');
  if (r.precio != null) set(['_mon', 'moneda'], r.moneda);
  const nt = el.notas || el.nota;
  if (nt && r.notas && !nt.value.includes(r.notas)) {
    nt.value = [nt.value.trim(), r.notas].filter(Boolean).join(' · ');
    nt.classList.add('auto');
  }
  if (scanTar.length && el.nota) {
    el.nota.value = scanTar[0].nota;
    el.nota.classList.add('auto');
  }
  let pp = scanTar.length
    ? ` Vi ${scanTar.length} tarifas (${scanTar.map((x) => h(x.nota) + ' ' + fmt(x.precio, x.moneda)).join(', ')}): ${el._precio ? 'se guardan todas para comparar' : 'puse la más barata'}.`
    : '';
  if (r.precio != null && r.porPersona != null && el.porPersona && el._precio) {
    el.porPersona.checked = r.porPersona;
    if (nV(t) > 1) pp += r.porPersona ? ' Tomé el precio como por persona.' : ' Tomé el precio como total del grupo.';
  }
  $('#scanMsg').innerHTML = ok.length
    ? `${ojo}<b>Completé: ${ok.join(', ')}.</b> Revisalo antes de guardar.${falta.length ? ` No encontré: ${falta.join(', ')}.` : ''}${pp}${r.otras.length ? ` También vi otra fecha (${r.otras.map((f) => fDate(f)).join(', ')}): si es la vuelta, cargala como otro tramo.` : ''}`
    : 'No reconocí datos de un pasaje. Probá con una captura más nítida o pegá el texto de la reserva.';
}
document.addEventListener('paste', (e) => {
  if (!$('#scan') || !$('#dlg').open) return;
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
  if (f) {
    e.preventDefault();
    scanFoto(f);
  }
});
function itemForm(t, clase, it, ini) {
  const base = {
    tramo: [
      { k: 'tipo', l: 'Medio de transporte', type: 'select', opts: Object.entries(TIPOS), def: 'bus' },
      { k: 'origen', l: 'Desde', req: 1, half: 1, ph: 'Ciudad' },
      { k: 'destino', l: 'Hasta', req: 1, half: 1, ph: 'Ciudad' },
      { k: 'fecha', l: 'Fecha', type: 'date', half: 1 },
      { k: 'hora', l: 'Hora de salida', type: 'time', half: 1 },
      { k: 'fechaFin', l: 'Llega el', type: 'date', half: 1 },
      { k: 'horaFin', l: 'Hora de llegada', type: 'time', half: 1 },
      { k: 'escalas', l: 'Escalas (si no es directo)', type: 'escalas' },
      { k: 'checkin', l: 'El check-in abre el (solo vuelos, opcional)', type: 'date' },
      { k: 'codigo', l: 'Número de reserva', ph: 'Ej. AB12CD (está en el correo de confirmación)' },
    ],
    hospedaje: [
      { k: 'ciudad', l: 'Ciudad', req: 1 },
      { k: 'codigo', l: 'Número de reserva (opcional)' },
      { k: 'direccion', type: 'lugar', l: 'Dirección (para calcular los traslados)', ph: 'Ej. Av. España 1234' },
      { k: 'fecha', l: 'Día de ingreso', type: 'date', half: 1 },
      { k: 'horaIn', l: 'Ingreso desde las', type: 'time', half: 1 },
      { k: 'fechaFin', l: 'Día de salida', type: 'date', half: 1 },
      { k: 'horaOut', l: 'Salida hasta las', type: 'time', half: 1 },
    ],
    actividad: [
      { k: 'nombre', l: 'Actividad', req: 1, ph: 'Ej. Excursión a las Salinas' },
      { k: 'ciudad', l: 'Ciudad' },
      { k: 'direccion', type: 'lugar', l: 'Dirección (para saber cómo llegar)', ph: 'Ej. Av. España 1234' },
      { k: 'fecha', l: 'Fecha', type: 'date', half: 1 },
      { k: 'hora', l: 'Hora', type: 'time', half: 1 },
    ],
  }[clase];
  const f = [
    ...base,
    { k: 'estado', l: 'Estado', type: 'select', opts: ESTADOS.map((e) => [e, e]), def: 'idea', half: 1 },
    {
      k: 'paga',
      l: 'Se paga',
      type: 'select',
      opts: [
        ['', 'Automático'],
        ['antes', 'Antes de salir'],
        ['viaje', 'Durante el viaje'],
      ],
      half: 1,
    },
    { k: 'porPersona', l: 'Los precios que cargo son por persona', type: 'checkbox', def: clase !== 'hospedaje' },
    { k: 'notas', l: 'Notas', type: 'textarea' },
  ].filter((x) => !(it && it.sep && x.k === 'codigo')); // por separado: cada código se cambia en su reserva
  if (!it || (clase !== 'actividad' && !it.opciones.length))
    f.push(
      {
        k: '_prov',
        l: clase === 'hospedaje' ? 'Primer lugar a comparar (opcional)' : 'Empresa o sitio (opcional)',
        ph: clase === 'hospedaje' ? 'Ej. Hostel La Posta' : 'Ej. Flecha Bus',
      },
      { k: '_precio', l: 'Precio', type: 'number', half: 1 },
      { k: '_mon', l: 'Moneda', type: 'select', opts: monOpts, def: t.moneda, half: 1 },
      { k: '_link', l: 'Enlace (opcional)', ph: 'https://…' },
    );
  const def = it || { fecha: t.desde || '', porPersona: clase !== 'hospedaje', ...ini };
  scanRes = null;
  scanTar = [];
  scanArch = [];
  scanFijo = !!(it && it.par);
  openForm(
    (it ? 'Editar ' : clase === 'actividad' ? 'Nueva ' : 'Nuevo ') + clase,
    f,
    def,
    (o) => {
      // con escalas, el día de llegada sale de los horarios
      if (clase === 'tramo' && o.escalas.length && o.fecha && o.hora && o.horaFin) {
        const min = addDays(o.fecha, Pasaje.saltos([o.hora, ...o.escalas.flatMap((e) => [e.llega, e.sale]), o.horaFin]));
        if (!o.fechaFin || o.fechaFin < min) o.fechaFin = min;
      }
      if (it && it.par && t.ruta) {
        // si se renombra una ciudad, se renombra en el recorrido
        const r = t.ruta,
          ps = [...r.paradas, r.vuelta],
          i = ps.findIndex((p) => p.id === it.par);
        if (i >= 0) {
          ps[i].ciudad = o.destino;
          if (i) ps[i - 1].ciudad = o.origen;
          else r.salida = o.origen;
        }
      }
      if (it && it.destino !== o.destino) delete it.sinHosp;
      const n = it ? Object.assign(it, o) : { id: uid(), clase, opciones: [], elegida: null, ...o };
      if (it) delete it.auto;
      if (scanRes && !n.sep) Object.assign(n, scanRes);
      if (scanArch.length) {
        n.conDoc = true;
        const fs = scanArch;
        (async () => {
          for (const f of fs) await Docs.agregar(n.id, f);
          render();
        })().catch(() => globo('No pude guardar la captura.'));
      } // la captura queda a mano sin internet
      if (!('_precio' in o)) return;
      if (o._precio != null) {
        n.opciones.push({
          id: uid(),
          proveedor: o._prov,
          precio: o._precio,
          moneda: o._mon,
          link: o._link,
          nota: (scanTar.find((x) => x.precio === o._precio) || {}).nota || '',
        });
        scanTar
          .filter((x) => x.precio !== o._precio)
          .forEach((x) =>
            n.opciones.push({ id: uid(), proveedor: o._prov, precio: x.precio, moneda: x.moneda, link: o._link, nota: x.nota }),
          );
      } else {
        const x = [o._prov, o.notas, o._link].filter(Boolean).join(' · ');
        n.notas = x;
      } // sin precio no hay opción: que no se pierdan empresa ni enlace
      ['_prov', '_precio', '_mon', '_link'].forEach((k) => delete n[k]);
      if (!it) t.items.push(n);
      if (preguntaHosp(t, n)) return () => dlgHosp(n);
    },
    clase === 'tramo' ? scanBox : '',
  );
}
function pagoForm(t, it) {
  const ops = it.opciones,
    n = nV(t),
    el = ops.find((o) => o.id === it.elegida) || (ops.length && cheapest(it));
  const tramo = it.clase === 'tramo' && !it.hora; // sin horario cargado, la fecha y el medio son provisorios: se confirman
  const ya = it.estado === 'pagado',
    mon = monPago(t),
    sp = it.sep && sepPrecio(t, it); // con lo que pagó cada uno ya cargado, no se pide el importe
  openForm(
    ops.length || sp ? '¿Cómo lo pagaron?' : '¿Cuánto pagaron?',
    [
      ...(tramo
        ? [
            { k: 'tipo', l: 'Medio', type: 'select', opts: Object.entries(TIPOS), def: it.tipo, half: 1 },
            { k: 'fecha', l: 'Fecha del pasaje', type: 'date', def: it.fecha, req: 1, half: 1 },
          ]
        : []),
      ...(sp
        ? []
        : ops.length
          ? [
              {
                k: 'op',
                l: '¿Cuál compraron?',
                type: 'select',
                opts: ops.map((o) => [
                  o.id,
                  `${o.proveedor || 'Opción'}${o.nota ? ' · ' + o.nota : ''} · ${fmt(optMonto(t, it, o), o.moneda)}${n > 1 ? ' en total' : ''}`,
                ]),
                def: el.id,
              },
              {
                k: 'cobro',
                l: `Importe cobrado${n > 1 ? ' en total' : ''} (opcional)`,
                type: 'number',
                def: it.cobro ? it.cobro.monto : '',
                ph: 'Vacío: el de arriba',
                half: 1,
              },
              { k: 'cobroMon', l: 'Moneda', type: 'select', opts: mon, def: it.cobro ? it.cobro.moneda : MON_PAGO, half: 1 },
            ]
          : [
              { k: 'monto', l: 'Importe pagado', type: 'number', req: 1, half: 1 },
              { k: 'moneda', l: 'Moneda', type: 'select', opts: mon, def: MON_PAGO, half: 1 },
              ...(n > 1
                ? [
                    {
                      k: 'es',
                      l: 'Ese importe es',
                      type: 'select',
                      opts: [
                        ['total', `el total de los ${n} viajeros`],
                        ['persona', 'por persona'],
                      ],
                      def: 'total',
                    },
                  ]
                : []),
              { k: 'prov', l: 'Empresa o sitio (opcional)', ph: 'Ej. JetSMART' },
            ]),
      { k: 'forma', l: 'Forma de pago', type: 'select', opts: formaOps, def: it.forma || (ya ? '' : S.ultForma) || '', half: 1 },
      {
        k: 'paga',
        l: '¿Cuándo se pagó?',
        type: 'select',
        opts: [
          ['antes', 'Antes de salir'],
          ['viaje', 'Durante el viaje'],
        ],
        def: ya ? cuando(t, it) : t.desde && hoy() >= t.desde ? 'viaje' : 'antes',
        half: 1,
      },
    ],
    {},
    (o) => {
      if (sp);
      else if (ops.length) {
        it.elegida = o.op;
        if (o.cobro > 0) it.cobro = { monto: o.cobro, moneda: o.cobroMon };
        else delete it.cobro;
      } else {
        const x = { id: uid(), proveedor: o.prov || 'Pagado', precio: o.monto, moneda: o.moneda, link: '', nota: '' };
        it.opciones.push(x);
        it.elegida = x.id;
        it.porPersona = o.es === 'persona';
      }
      if (tramo) {
        const dur = it.fecha && it.fechaFin ? Math.max(0, nDias(it.fecha, it.fechaFin)) : 0;
        it.tipo = o.tipo;
        it.fecha = o.fecha;
        it.fechaFin = addDays(o.fecha, dur);
      }
      it.estado = 'pagado';
      it.paga = o.paga;
      if (!ya || !it.pagoEl) it.pagoEl = hoy();
      if (o.forma) it.forma = S.ultForma = o.forma;
      else delete it.forma;
    },
  );
}
function optForm(t, it, o) {
  openForm(
    o ? 'Editar opción' : 'Nueva opción de precio',
    [
      {
        k: 'proveedor',
        l: it.clase === 'hospedaje' ? 'Lugar' : 'Empresa o sitio',
        req: 1,
        ph: it.clase === 'hospedaje' ? 'Ej. Airbnb centro' : 'Ej. Flybondi',
      },
      { k: 'precio', l: it.clase === 'hospedaje' ? 'Precio de toda la estadía' : 'Precio', type: 'number', req: 1, half: 1 },
      { k: 'moneda', l: 'Moneda', type: 'select', opts: monOpts, def: t.moneda, half: 1 },
      { k: 'link', l: 'Enlace', ph: 'https://…' },
      { k: 'nota', l: 'Detalle', ph: 'Ej. con valija, cancelación gratis, desayuno' },
    ],
    o || {},
    (v) => {
      if (o) Object.assign(o, v);
      else it.opciones.push({ id: uid(), ...v });
    },
    it.clase === 'tramo' ? scanBox : '',
  );
}
function gastoForm(t, g, ini) {
  openForm(
    g ? 'Editar gasto' : 'Nuevo gasto',
    [
      { k: 'desc', l: 'Descripción', ph: 'Ej. Uber al aeropuerto' },
      { k: 'monto', l: 'Monto', type: 'number', req: 1, half: 1 },
      { k: 'moneda', l: 'Moneda', type: 'select', opts: monPago(t), def: MON_PAGO, half: 1 },
      { k: 'forma', l: 'Forma de pago', type: 'select', opts: formaOps, def: g ? '' : S.ultForma || '' },
      { k: 'cat', l: 'Categoría', type: 'select', opts: CATS.map((c) => [c, c]), def: 'Comida', half: 1 },
      { k: 'fecha', l: 'Fecha', type: 'date', def: hoy(), half: 1 },
      ...(t.viajeros.length > 1
        ? [{ k: 'pagoPor', l: '¿Quién pagó?', type: 'select', opts: [['', '—'], ...t.viajeros.map((v) => [v, v])] }]
        : []),
    ],
    g || ini || {},
    (v) => {
      if (v.forma) S.ultForma = v.forma;
      if (g) Object.assign(g, v);
      else t.gastos.push({ id: uid(), ...v });
    },
  );
}

export { gastoForm, itemForm, optForm, pagoForm, scanAplicar, scanFoto, scanRuta };

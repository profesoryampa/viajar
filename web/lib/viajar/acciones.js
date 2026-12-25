import { gastoForm, itemForm, optForm, pagoForm, scanAplicar, scanFoto, scanRuta } from './captura';
import { fHora } from './checkin';
import { recordatorios } from './ciudad';
import { llegada, sigue } from './conexiones';
import { updConv } from './conversor';
import { copiaHecha } from './copias';
import { refreshRates } from './cotizaciones';
import { paradaId } from './dias';
import { avisar, confirmar } from './dialogos';
import { Docs } from './docs';
import { eqForm } from './equipaje';
import { $, ESTADOS, S, V, enc, ponerV, save, trip, uid, uidViaje } from './estado';
import { addDays, hoy, iso } from './fechas';
import { escFila, openForm, tripForm } from './formularios';
import { Nube } from './nube';
import { Pasaje } from './pasaje';
import { nParada, nochesForm, rutaForm } from './recorrido';
import { subteDe } from './subte';
import { Traslados } from './traslados';
import { globo } from './uso';
import { render } from './vistas';

/* ============ Acciones ============ */
const item = (id) => trip().items.find((x) => x.id === id);
const abrirViaje = (id, tab = 'hoy') => {
  ponerV({ view: 'trip', tripId: id, tab, city: null, ab: new Set(), pas: false });
  S.ult = id;
};
const A_BASE = {
  home() {
    V.view = 'home';
    V.tripId = null;
    S.ult = null;
  },
  goConv() {
    V.view = 'conv';
  },
  goCons() {
    V.view = 'cons';
  },
  eqEdit(d) {
    eqForm(trip(), item(d.id));
    return false;
  },
  open(d) {
    abrirViaje(d.id);
  },
  tab(d) {
    V.view = 'trip';
    V.tab = d.id;
  },
  newTrip() {
    tripForm();
    return false;
  },
  editTrip() {
    tripForm(trip());
    return false;
  },
  dup(d) {
    const t = S.trips.find((x) => x.id === d.id),
      n = JSON.parse(JSON.stringify(t));
    n.id = uidViaje();
    n.nombre = t.nombre + ' (copia)';
    n.gastos = [];
    const ids = {};
    n.items.forEach((i) => (ids[i.id] = uid()));
    n.items.forEach((i) => {
      i.id = ids[i.id];
      if (i.de) i.de = ids[i.de];
      if (i.eqDe) i.eqDe = ids[i.eqDe];
      delete i.checkin;
      delete i.checkinHecho;
      delete i.chk;
      delete i.fron;
      delete i.sep;
      delete i.codigo;
      delete i.apellido;
      delete i.agNom;
      delete i.agCod;
      delete i.agOjo;
      delete i.conDoc;
      i.estado = 'idea';
      delete i.pagoEl;
      delete i.paga;
      delete i.forma;
      delete i.cobro;
    });
    delete n.prep;
    S.trips.push(n);
  },
  delTrip(d) {
    const t = S.trips.find((x) => x.id === d.id);
    const ajeno = Nube.deOtro(d.id);
    confirmar({
      titulo: ajeno ? `¿Dejar de ver «${t.nombre}»?` : `¿Borrar el viaje «${t.nombre}»?`,
      texto: ajeno
        ? 'Lo creó otra persona: se quita de tu app con todos sus datos, pero las demás personas lo siguen viendo.'
        : 'Se borra con todos sus datos. También lo dejan de ver las personas invitadas.',
      aceptar: ajeno ? 'Quitar de mi app' : 'Borrar viaje',
      peligro: true,
    }).then((si) => {
      if (!si) return;
      Nube.quitar(t);
      S.trips = S.trips.filter((x) => x.id !== d.id);
      save();
      render();
    });
    return false;
  },
  addItem(d) {
    itemForm(trip(), d.id);
    return false;
  },
  editItem(d) {
    const it = item(d.id);
    itemForm(trip(), it.clase, it);
    return false;
  },
  delItem(d) {
    const t = trip(),
      delRecorrido = item(d.id).ord != null;
    confirmar({
      titulo: delRecorrido ? '¿Borrar los datos cargados?' : '¿Borrar este elemento?',
      texto: delRecorrido
        ? 'El lugar sigue en el recorrido, pendiente de completar. Sus archivos adjuntos también se borran.'
        : 'Se quita del itinerario junto con sus archivos adjuntos.',
      aceptar: 'Borrar',
      peligro: true,
    }).then((si) => {
      if (!si) return;
      Docs.quitarDe([d.id]);
      t.items = t.items.filter((x) => x.id !== d.id);
      save();
      render();
    });
    return false;
  },
  estado(d) {
    const it = item(d.id);
    it.estado = ESTADOS[(ESTADOS.indexOf(it.estado) + 1) % 3];
  },
  addOpt(d) {
    optForm(trip(), item(d.id));
    return false;
  },
  editOpt(d) {
    const it = item(d.id);
    optForm(
      trip(),
      it,
      it.opciones.find((o) => o.id === d.o),
    );
    return false;
  },
  delOpt(d) {
    const it = item(d.id);
    it.opciones = it.opciones.filter((o) => o.id !== d.o);
    if (it.elegida === d.o) it.elegida = null;
  },
  pick(d) {
    const it = item(d.id);
    it.elegida = it.elegida === d.o ? null : d.o;
    delete it.cobro;
  },
  addGasto() {
    gastoForm(trip());
    return false;
  },
  editGasto(d) {
    gastoForm(
      trip(),
      trip().gastos.find((g) => g.id === d.id),
    );
    return false;
  },
  delGasto(d) {
    trip().gastos = trip().gastos.filter((g) => g.id !== d.id);
  },
  city(d) {
    V.city = d.id;
  },
  addCity() {
    openForm('Agregar ciudad', [{ k: 'c', l: 'Ciudad', req: 1, ph: 'Ej. Santiago, Chile' }], {}, (o) => {
      const t = trip();
      (t.ciudades = t.ciudades || []).push(o.c);
      V.city = o.c;
    });
    return false;
  },
  ruta(d) {
    const o = $('#rDesde').value.trim(),
      a = $('#rHasta').value.trim();
    if (!o || !a) {
      avisar('Falta completar el recorrido', { texto: 'Escribí desde dónde salís y hasta dónde vas.', tipo: 'info' });
      return false;
    }
    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${enc(o + ', ' + V.city)}&destination=${enc(a + ', ' + V.city)}&travelmode=${d.id}`,
      '_blank',
      'noopener',
    );
    return false;
  },
  swap() {
    const c = S.conv;
    [c.de, c.a] = [c.a, c.de];
  },
  tipo(d) {
    S.tipoARS = d.id;
  },
  rates(d, el) {
    el.textContent = 'Actualizando…';
    refreshRates().then((ok) => {
      render();
      if (!ok) avisar('No pude actualizar las cotizaciones', { texto: 'Revisá la conexión y probá de nuevo.' });
    });
    return false;
  },
  close() {
    $('#dlg').close();
    return false;
  },
  hospSi(d) {
    const t = trip(),
      it = item(d.id),
      l = llegada(it);
    $('#dlg').close();
    const p = t.ruta && t.ruta.paradas.find((x) => x.id === it.par);
    if (p) {
      nochesForm(t, p);
      return false;
    }
    delete it.sinHosp;
    save();
    render();
    const s = sigue(t, it);
    itemForm(t, 'hospedaje', null, { ciudad: it.destino, fecha: l.fecha, fechaFin: s && s.fecha > l.fecha ? s.fecha : '' });
    return false;
  },
  hospNo(d) {
    const t = trip(),
      it = item(d.id);
    $('#dlg').close();
    const p = t.ruta && t.ruta.paradas.find((x) => x.id === it.par);
    if (p) {
      p.noches = 0;
      return;
    }
    it.sinHosp = true;
    save();
    render();
    if (!sigue(t, it)) itemForm(t, 'tramo', null, { origen: it.destino, fecha: llegada(it).fecha || t.desde || '' });
    return false;
  },
  yaPago(d) {
    pagoForm(trip(), item(d.id));
    return false;
  },
  rutaNueva() {
    rutaForm(trip());
    return false;
  },
  rAgregar() {
    openForm('Agregar parada', [{ k: 'c', l: 'Ciudad', req: 1, ph: 'Ej. Arica' }], {}, (o) => {
      const p = trip().ruta.paradas,
        n = nParada(o.c);
      p.splice(p.length - 1, 0, n);
      V.ab.add(n.id);
    });
    return false;
  },
  rNoche(d, b) {
    const p = paradaId(d.id),
      n = p.noches;
    p.noches = n == null ? (+d.o > 0 ? 1 : 0) : Math.min(30, Math.max(0, n + +d.o));
    if (p.noches) p.fijo = true;
    else delete p.fijo;
    const id = b.id;
    save();
    render();
    document.getElementById(id)?.focus({ preventScroll: true });
    return false;
  },
  rQuitar(d) {
    const r = trip().ruta;
    r.paradas = r.paradas.filter((p) => p.id !== d.id);
  },
  rMover(d) {
    const p = trip().ruta.paradas,
      i = p.findIndex((x) => x.id === d.id),
      j = i + +d.o;
    if (p[j]) [p[i], p[j]] = [p[j], p[i]];
  },
  escAdd() {
    $('#escs').insertAdjacentHTML('beforeend', escFila());
    $('#escs .escr:last-child input').focus();
    return false;
  },
  escDel(d, el) {
    el.closest('.escr').remove();
    return false;
  },
  chkHecho(d) {
    const t = S.trips.find((x) => x.id === (d.t || V.tripId)),
      it = t.items.find((x) => x.id === d.id);
    if (it.checkinHecho) delete it.checkinHecho;
    else it.checkinHecho = true;
  },
  trasEdit(d) {
    const it = item(d.id);
    openForm(
      '¿De dónde salen?',
      [
        { k: 'partida', type: 'lugar', ciudad: it.origen, l: `Dirección o lugar en ${it.origen}`, ph: 'Escriban o peguen de Google Maps' },
        {
          k: 'lugarSale',
          l: it.tipo === 'avion' ? 'Aeropuerto (si no es el habitual)' : 'Terminal o estación (si no es la habitual)',
          ph: 'Vacío: la habitual',
        },
      ],
      it,
      (o) => {
        Object.assign(it, o);
      },
    );
    return false;
  },
  trasSumar(d, b) {
    const t = trip(),
      it = item(d.id);
    b.disabled = true;
    Traslados.calcular(t, it)
      .then((p) => {
        if (!p) return;
        const su = d.o === 'subte' && subteDe(it, p);
        const sal = su ? su.sal : p.salir,
          f = sal ? iso(new Date(sal.getFullYear(), sal.getMonth(), sal.getDate(), 12)) : it.fecha;
        t.items.push({
          id: uid(),
          de: it.id,
          clase: 'tramo',
          tipo: su ? 'subte' : 'taxi',
          origen: p.desde.txt,
          destino: p.est.txt,
          fecha: f,
          hora: sal ? fHora(sal) : '',
          estado: 'idea',
          porPersona: !!su,
          notas: '',
          escalas: [],
          elegida: null,
          opciones: [
            {
              id: uid(),
              proveedor: su ? `${su.v.sis.n}${su.v.bus ? ' + bus' : ''} (estimado)` : 'Uber (estimado)',
              precio: su ? su.v.costo : p.costo,
              moneda: p.mon,
              link: '',
              nota: '',
            },
          ],
        });
        save();
        render();
        b.textContent = '✓ Sumado';
      })
      .catch(() => {
        b.disabled = false;
      });
    return false;
  },
  ics(d, b) {
    const t = trip();
    b.disabled = true;
    globo('Preparando los avisos…');
    recordatorios(t).then((s) => {
      b.disabled = false;
      $('#globo').hidden = true;
      if (!s) {
        avisar('No hay avisos próximos', { texto: 'Cargá los pasajes con fecha y hora para poder armarlos.', tipo: 'info' });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([s], { type: 'text/calendar' }));
      a.download = 'avisos-' + t.nombre.replace(/[^\p{L}\d]+/gu, '-') + '.ics';
      a.click();
    });
    return false;
  },
  foto() {
    $('#scanFile').click();
    return false;
  },
  leerTexto() {
    scanAplicar(Pasaje.interpretar($('#scanTxt').value, trip().desde || hoy(), scanRuta()));
    return false;
  },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ trips: S.trips }, null, 1)], { type: 'application/json' }));
    a.download = 'mis-viajes-' + hoy() + '.json';
    a.click();
    copiaHecha();
    save();
    render();
    globo('✓ Copia guardada en Descargas. Los archivos adjuntos no se incluyen.');
    return false;
  },
  import() {
    $('#file').click();
    return false;
  },
  demo() {
    const d = addDays(hoy(), 20),
      o = (p, pr, m, n) => ({ id: uid(), proveedor: p, precio: pr, moneda: m || 'ARS', link: '', nota: n || '' });
    const t = {
      id: uidViaje(),
      nombre: 'Norte gasolero (ejemplo)',
      desde: d,
      hasta: addDays(d, 8),
      viajeros: ['Javi', 'Caro'],
      presupuesto: 1500000,
      moneda: 'ARS',
      gastos: [],
      ciudades: [],
      notasCiudad: {},
      items: [
        {
          id: uid(),
          clase: 'tramo',
          tipo: 'avion',
          origen: 'Buenos Aires',
          destino: 'Salta',
          fecha: d,
          hora: '07:40',
          estado: 'idea',
          porPersona: true,
          notas: '',
          elegida: null,
          opciones: [o('Low cost', 95000, 'ARS', 'solo mochila'), o('Aerolínea tradicional', 128000, 'ARS', 'con valija')],
        },
        {
          id: uid(),
          clase: 'hospedaje',
          ciudad: 'Salta',
          fecha: d,
          fechaFin: addDays(d, 3),
          estado: 'idea',
          porPersona: false,
          notas: '',
          elegida: null,
          opciones: [o('Hostel céntrico, habitación doble', 135000), o('Departamento', 60, 'USD', 'con cocina')],
        },
        {
          id: uid(),
          clase: 'tramo',
          tipo: 'bus',
          origen: 'Salta',
          destino: 'Tilcara',
          fecha: addDays(d, 3),
          hora: '09:00',
          estado: 'idea',
          porPersona: true,
          notas: '',
          elegida: null,
          opciones: [o('Micro de línea', 22000)],
        },
        {
          id: uid(),
          clase: 'hospedaje',
          ciudad: 'Tilcara',
          fecha: addDays(d, 3),
          fechaFin: addDays(d, 7),
          estado: 'idea',
          porPersona: false,
          notas: '',
          elegida: null,
          opciones: [o('Hostal con desayuno', 180000)],
        },
        {
          id: uid(),
          clase: 'actividad',
          nombre: 'Excursión a Salinas Grandes',
          ciudad: 'Tilcara',
          fecha: addDays(d, 5),
          hora: '08:00',
          estado: 'idea',
          porPersona: true,
          notas: '',
          elegida: null,
          opciones: [o('Combi compartida', 45000)],
        },
      ],
    };
    t.gastos.push({ id: uid(), desc: 'Empanadas y humitas', monto: 18000, moneda: 'ARS', cat: 'Comida', fecha: d, pagoPor: 'Javi' });
    S.trips.push(t);
    abrirViaje(t.id);
  },
};
const C_BASE = {
  foto(el) {
    const f = el.files[0];
    el.value = '';
    scanFoto(f);
  },
  cm(el) {
    S.conv.m = el.value;
    save();
    updConv();
  },
  cd(el) {
    S.conv.de = el.value;
    save();
    updConv();
  },
  ca(el) {
    S.conv.a = el.value;
    save();
    updConv();
  },
  manual(el) {
    S.manualARS = +el.value || null;
    save();
    updConv();
  },
  nota(el) {
    const t = trip();
    (t.notasCiudad = t.notasCiudad || {})[V.city.toLowerCase()] = el.value;
    save();
  },
};

export { A_BASE, C_BASE, abrirViaje, item };

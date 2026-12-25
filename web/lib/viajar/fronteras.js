/* Cruces de frontera: qué piden para entrar a cada país, qué formulario hacer y desde cuándo. Pensado para viajar con documento argentino.
   Revisado el 24/12/2026 en las páginas oficiales que se citan en cada país. */
import { item } from './acciones';
import { URBANO, llegada } from './conexiones';
import { S, TIPOS, enc, h, trip } from './estado';
import { fDate, hoy } from './fechas';
import { diaSem, fIso } from './hospedaje';
import { cruza, paisDe, viajes } from './uso';

const FRONTERAS = {
  chile: {
    n: 'Chile',
    b: '🇨🇱',
    form: {
      k: 'sag',
      n: 'Declaración Jurada Digital (SAG y Aduana)',
      url: 'https://www.ingresoachile.cl',
      tx: 'Obligatoria y gratis. La hace <b>cada persona mayor de 18 años</b>, aunque no lleve nada para declarar.',
    },
    pasos: [
      'Entren al formulario, elijan la nacionalidad y completen los datos de cada viajero.',
      'Marquen si llevan alimentos u otros productos de origen vegetal o animal, mercadería o dinero para declarar. Ante la duda, declaren.',
      'Al terminar, guarden el comprobante de cada uno en el celular. Pueden adjuntarlo acá para tenerlo sin internet.',
      'Si no llegaron a hacerla, en el control hay un código QR o un formulario en papel.',
    ],
    doc: (d) =>
      `<b>DNI argentino</b> físico o pasaporte. Para entrar con DNI, el consulado de Chile pide que tenga al menos <b>6 meses de vigencia</b>${d ? `: que no venza antes del ${d}` : ''}.`,
    mas: [
      '<b>Sin declarar no pasan</b> fruta, verdura, carne, fiambres, lácteos ni miel: hay multa. Terminen o tiren la comida antes del control.',
      'Guarden la <b>tarjeta migratoria de la PDI</b> que les den al entrar: la piden al salir de Chile.',
    ],
    fte: [
      ['Formulario SAG', 'https://dj.sag.gob.cl/'],
      ['SAG', 'https://www.sag.gob.cl/ambitos-de-accion/declaracion-jurada-sag-de-ingreso-chile'],
      [
        'Aduana de Chile',
        'https://www.aduana.cl/recomiendan-uso-de-declaracion-digital-aduana-sag-para-agilizar-tramite/aduana/2024-03-27/131826.html',
      ],
      ['Consulado de Chile', 'https://www.chile.gob.cl/buenos-aires/visas/visas'],
      ['Cancillería argentina', 'https://www.cancilleria.gob.ar/es/recomendaciones-turistas-paises-limitrofes-verano-2026'],
    ],
  },
  peru: {
    n: 'Perú',
    b: '🇵🇪',
    nada: 'Si solo llevan ropa y cosas de uso personal, <b>no hay formulario para completar antes de viajar</b>.',
    bajar: [
      [
        'Declaración de equipaje (PDF)',
        'https://www.sunat.gob.pe/orientacionaduanera/viajeros/formatos/DDJJ-Espanol.pdf',
        'Solo si llevan algo para declarar: regalos o compras por más de <b>USD 500</b> en total, más de <b>USD 10.000</b> en efectivo o productos agropecuarios. Trae la lista de lo que pasa sin declarar.',
      ],
      [
        'Tarjeta Andina de Migración (TAM)',
        'https://cel.migraciones.gob.pe/ConsultaTAMVirtual/VerificarTAM',
        'Se descarga <b>después de entrar</b>, gratis, con el número de documento. Muestra cuántos días les autorizaron.',
      ],
    ],
    doc: () => '<b>DNI argentino</b> vigente y físico, o pasaporte con al menos 6 meses de validez.',
    mas: [
      'Pregunten <b>cuántos días les autorizan</b>: el máximo es 90 y no se puede extender. Pasarse tiene multa por día.',
      'No se vayan del control sin que <b>registren la entrada</b>: sin ese registro hay problemas para salir del Perú.',
      'No lleven fruta: hay controles por la mosca de la fruta.',
    ],
    tierra:
      'La TAM por internet está confirmada para aeropuertos. En el cruce por tierra puede no aparecer: pidan un comprobante de la entrada y guárdenlo.',
    fte: [
      ['Consulado argentino en Lima', 'https://clima.cancilleria.gob.ar/es/recomendaciones-utiles-para-el-turista'],
      ['Aduana de Perú', 'https://www.sunat.gob.pe/orientacionaduanera/viajeros/equipaje_declaracion_jurada.html'],
      [
        'Migraciones de Perú',
        'https://www.gob.pe/institucion/migraciones/campa%C3%B1as/28799-descarga-tu-tarjeta-andina-de-migracion-virtual',
      ],
    ],
  },
};
const fronDe = (it) => (it.clase === 'tramo' && !URBANO.includes(it.tipo) && cruza(it) ? FRONTERAS[paisDe(it.destino)] : null);
const fronCruces = (t) => viajes(t).filter(fronDe);
const fronMas = (f, n) => {
  const d = new Date(f + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return fIso(d);
};
const fronPaso = (it) => {
  const l = llegada(it);
  return !!l.fecha && l.fecha < hoy();
};
// El formulario pide la fecha de llegada al país y vale solo para ese día: se abre 48 h antes y conviene hacerlo hasta el día anterior
function fronFechas(it) {
  const l = llegada(it);
  if (!it.fecha || !l.fecha) return null;
  const abre = fronMas(l.fecha, -2),
    noche = l.fecha > it.fecha;
  return { dia: l.fecha, abre, fin: fronMas(l.fecha, -1), noche, ya: hoy() >= abre };
}
const fronQuien = (t) => (t.viajeros.length ? t.viajeros : ['Listo']);
const fronOk = (t, it, v) => !!(t.prep || {}).sag || (it.fron || []).includes(v);
const fronFaltan = (t, it) => {
  const f = fronDe(it);
  return f && f.form ? fronQuien(t).filter((v) => !fronOk(t, it, v)) : [];
};
function calFron(it, f, x) {
  const a = x.abre.replace(/-/g, ''),
    b = fronMas(x.abre, 1).replace(/-/g, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${enc('Hacer la declaración para entrar a ' + f.n)}&dates=${a}/${b}&details=${enc(`${f.form.url} · Una por cada mayor de 18 años. Fecha de llegada: ${fDate(x.dia)}`)}`;
}
const fronA = (u, tx, c = 'small') => `<a class="${c}" target="_blank" rel="noopener" href="${h(u)}">${tx} ↗</a>`;
function fronHtml(t, it) {
  const f = fronDe(it);
  if (!f) return '';
  const x = fronFechas(it),
    paso = fronPaso(it),
    falta = fronFaltan(t, it),
    sies = x ? fDate(vence6(x.dia), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  let a = '';
  if (f.form) {
    a = `<div class="fform"><b>📝 ${f.form.n}</b><div>${f.form.tx}</div>${x ? `<div>🗓️ Háganla entre el <b>${diaSem(x.abre)}</b> y el <b>${diaSem(x.fin)}</b>, antes de viajar. Como fecha de llegada pongan <b>${diaSem(x.dia)}</b>: vale solo para ese día.</div>${x.noche ? `<div class="small mute">Salen el ${diaSem(it.fecha)} y llegan el ${diaSem(x.dia)}. Pregunten a la empresa si pasan el control después de la medianoche; si es antes, la fecha es la del día de salida.</div>` : ''}` : '<div class="mute small">Cargá la fecha del viaje para saber qué día hacerla.</div>'}
      <div class="row">${fronA(f.form.url, 'Completar el formulario', 'btn pri')}<button data-a="docMas" data-id="${it.id}">📎 Guardar comprobante</button>${x && !x.ya ? fronA(calFron(it, f, x), '📅 Avisarme en Google Calendar') : ''}</div>
      <div class="chips fq"><span class="small mute">¿Quién ya la hizo?</span>${fronQuien(t)
        .map((v) => {
          const s = fronOk(t, it, v);
          return `<button data-a="fronOk" data-id="${it.id}" data-v="${h(v)}" class="${s ? 'on' : ''}" aria-pressed="${s}">${s ? '✓ ' : ''}${h(v)}</button>`;
        })
        .join('')}</div></div>`;
  } else {
    a = `<div class="fform"><div>📝 ${f.nada}</div>${f.bajar.map(([n, u, tx]) => `<div class="fb">${fronA(u, n, 'btn')}<div class="small">${tx}</div></div>`).join('')}${it.tipo !== 'avion' && f.tierra ? `<div class="small mute">${f.tierra}</div>` : ''}</div>`;
  }
  return `<div class="tras fron"><div><b>🛂 Entrar a ${f.n} ${f.b}</b>${f.form && !paso ? (falta.length ? ' <span class="badge b-idea">falta la declaración</span>' : ' <span class="badge b-pagado">declaración lista</span>') : ''}</div>
    <div>🪪 ${f.doc(sies)}</div>${a}
    <details><summary>Paso a paso y qué tener en cuenta</summary><ul>${[...(f.pasos || []), ...f.mas].map((y) => `<li>${y}</li>`).join('')}</ul></details>
    <div class="small mute">Fuentes oficiales, revisadas el 24/12/2026: ${f.fte.map(([n, u]) => fronA(u, n)).join(' · ')}</div></div>`;
}
const vence6 = (d) => {
  const [y, m, x] = d.split('-').map(Number),
    u = new Date(y, m + 6, 0).getDate();
  return fIso(new Date(y, m + 5, Math.min(x, u)));
};
function tabFron(t) {
  const l = fronCruces(t);
  return `<p class="mute">Qué piden para entrar a cada país del recorrido y dónde están los formularios. Pensado para viajar con documento argentino.</p>
    ${l.length ? `<div class="colum">${l.map((it) => `<div class="card"><div class="small mute">${TIPOS[it.tipo].split(' ')[0]} ${it.fecha ? diaSem(it.fecha) + ' · ' : ''}${h(it.origen)} → ${h(it.destino)}</div>${fronHtml(t, it)}</div>`).join('')}</div>` : '<div class="card mute">En este viaje no hay cruces a Chile ni a Perú. Aparecen solos cuando cargan un tramo entre dos países.</div>'}
    <p class="small mute">Las reglas cambian: vuelvan a mirarlas la semana antes de viajar. Si viaja un menor sin alguno de los padres, hace falta autorización.</p>`;
}
// Aviso arriba de todo: desde que se puede hacer la declaración y hasta que cruzan
function avisosFron(ts) {
  return ts
    .flatMap((t) => fronCruces(t).map((it) => ({ t, it, x: fronFechas(it), q: fronFaltan(t, it) })))
    .filter(({ x, q, it }) => x && q.length && x.ya && !fronPaso(it))
    .map(({ t, it, x, q }) => {
      const f = fronDe(it);
      return `<div class="card aviso ya row"><span class="grow">📝 <b>Ya pueden hacer la declaración para entrar a ${f.n}</b>${t.viajeros.length ? ` · falta ${q.map(h).join(' y ')}` : ''}. Fecha de llegada: <b>${diaSem(x.dia)}</b>.</span>${fronA(f.form.url, 'Completar', 'btn pri')}<button data-a="fronTodos" data-id="${it.id}" data-t="${t.id}">Ya está</button></div>`;
    })
    .join('');
}
// La lista "Antes de salir" y los cruces comparten la misma marca
const fronSync = (t) => {
  const l = fronCruces(t).filter((i) => (fronDe(i) || {}).form);
  t.prep = { ...t.prep, sag: l.length > 0 && l.every((i) => fronQuien(t).every((v) => (i.fron || []).includes(v))) };
};
const fronAntes = (t) => {
  if ((t.prep || {}).sag)
    fronCruces(t).forEach((i) => {
      if (fronDe(i).form) i.fron = [...fronQuien(t)];
    });
};
const A_FRON = {
  fronOk(d) {
    const t = trip(),
      it = item(d.id);
    fronAntes(t);
    const s = new Set(it.fron || []);
    s.has(d.v) ? s.delete(d.v) : s.add(d.v);
    it.fron = [...s];
    fronSync(t);
  },
  fronTodos(d) {
    const t = S.trips.find((x) => x.id === d.t),
      it = t.items.find((x) => x.id === d.id);
    it.fron = [...fronQuien(t)];
    fronSync(t);
  },
};
// Para el PDF: una línea por cruce, sin emojis
function fronTexto(t, it) {
  const f = fronDe(it);
  if (!f) return [];
  const x = fronFechas(it),
    d = document.createElement('div');
  d.innerHTML = f.doc(x ? fDate(vence6(x.dia), { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  return [
    `Entrar a ${f.n}: ${d.textContent}`,
    f.form
      ? fronFaltan(t, it).length
        ? `Declaración obligatoria y gratis, una por persona, en ${f.form.url.replace('https://www.', '')}${x ? `: hacerla entre el ${diaSem(x.abre)} y el ${diaSem(x.fin)}, con fecha de llegada ${diaSem(x.dia)}` : ''}.`
        : 'Declaración de ingreso: hecha.'
      : 'Sin formulario previo si solo llevan cosas de uso personal.',
  ];
}

export { A_FRON, avisosFron, fronDe, fronFaltan, fronFechas, fronHtml, fronTexto, tabFron };

/* Celular y roaming en pantalla: qué tiene cada persona en cada país, los avisos antes de cruzar, el calendario y el control del revisor.
   t.cel = { Javi: { emp, modo, gb, ok: { chile: true }, pk: { peru: { dias, gb, desde } } } } · los datos de cada empresa están en roaming.js */
import { abrirViaje } from './acciones';
import { llegada } from './conexiones';
import { S, h, trip } from './estado';
import { addDays, fDate, fmt, hoy, nDias } from './fechas';
import { openForm } from './formularios';
import { diaSem } from './hospedaje';
import { nombres } from './pasajeros';
import { EMPRESAS, PAISES, opcionCel, packAlcanza } from './roaming';
import { cruza, globo, paisDe, viajes } from './uso';

const celQuien = (t) => (t.viajeros.length ? t.viajeros : ['Mi celular']);
const celDe = (t, v) => (t.cel || {})[v] || {};
const paisN = (e) => (PAISES[e.pais] || [e.nom, '🌎'])[0];
const vence = (p) => addDays(p.desde, p.dias);

/* ---- En qué países están y entre qué fechas ---- */
function estadias(t) {
  const m = new Map(),
    vs = viajes(t).filter((x) => x.fecha && cruza(x));
  vs.forEach((it, i) => {
    const pais = paisDe(it.destino);
    if (pais === 'argentina') return;
    const sig = vs.slice(i + 1).find((x) => paisDe(x.origen) === pais),
      entra = llegada(it).fecha || it.fecha,
      sale = [(sig && sig.fecha) || t.hasta || entra, entra].sort()[1],
      ya = m.get(pais);
    if (ya) ya.sale = sale;
    else
      m.set(pais, {
        pais,
        nom: pais[0].toUpperCase() + pais.slice(1),
        it,
        cruce: it.fecha,
        entra,
        sale,
        compra: addDays(it.fecha, -1),
        afuera: paisDe(it.origen) !== 'argentina',
        por: it.origen,
      });
  });
  const l = [...m.values()];
  l.forEach((e) => (e.casa = l[0].compra));
  return l;
}
const opcion = (t, v, e) => opcionCel(celDe(t, v), e.pais, e);
// Resuelto: lo marcaron, anotaron un pack o el abono lo incluye según la web de la empresa
const celOk = (t, v, e) => {
  const c = celDe(t, v),
    o = opcion(t, v, e);
  return (t.prep || {}).chip === true || !!(c.ok || {})[e.pais] || !!(c.pk || {})[e.pais] || (o.est === 'plan' && o.ok);
};
const celFaltan = (t, e) => celQuien(t).filter((v) => !celOk(t, v, e));

/* ---- Textos ---- */
const packTx = (k) => `${k.veces > 1 ? `${k.veces} packs` : 'pack'} «${k.n}» de ${k.gb} GB por ${k.dias} días`;
const donde = (E) => (E.app.startsWith('la ') ? 'en ' + E.app : 'en la app ' + E.app);
const enlace = (u, tx, c = 'small') => `<a class="${c}" target="_blank" rel="noopener" href="${h(u)}">${tx} ↗</a>`;
function opcionHtml(t, v, e) {
  const o = opcion(t, v, e),
    n = paisN(e),
    E = o.E;
  if (o.est === 'empresa') return '<div class="mute">Elegí la empresa para ver qué conviene.</div>';
  if (o.est === 'gigas') return '<div class="mute">Falta cargar de cuántos gigas es el abono.</div>';
  if (o.est === 'nose')
    return `<div>No tengo datos ${E ? `de ${E.n} para ${n}` : 'de esa empresa'}. Preguntale si ese país está incluido y cuánto cuesta un pack.</div>`;
  if (o.est === 'plan') {
    const cuanto = o.gb ? `: <b>${o.gb} GB${E.dudoso ? '' : ' por mes'}</b> para usar afuera, sumando todos los países` : '';
    return o.ok
      ? `<div>✅ El abono ya incluye ${n}${cuanto}. No hay que comprar nada.</div><div class="small mute">Miralo ${donde(E)} antes de viajar, por si tu plan es de los viejos.</div>`
      : `<div>🔎 El abono debería incluir ${n}${cuanto}. <b>Confirmalo ${donde(E)}</b> y después marcalo como resuelto.</div>`;
  }
  if (o.est === 'suelto')
    return `<div>⚠️ ${E.n} no vende packs para líneas con recarga. En ${n} cobra unos <b>${fmt(o.suelto.p, 'ARS')} cada ${o.suelto.mb} MB</b>: se va muy rápido.</div>
      <div>Conviene un chip local o una eSIM, o usar el internet de quien viaje con pack. Mientras tanto, dejá apagado «Roaming de datos».</div>`;
  const k = o.pack;
  return `<div>📦 ${k.veces > 1 ? 'Ninguno cubre todos los días: harían falta' : 'Conviene el'} <b>${packTx(k)}</b>, unos <b>${fmt(k.p * k.veces, 'ARS')}</b>.${k.gb * k.veces <= 1 ? ' Con 1 GB alcanza para mensajes y mapas, no para videos.' : ''}</div>
    <div>🗓️ ${o.casa ? `Se puede comprar <b>en Argentina</b>, desde el ${diaSem(e.casa)}: alcanza hasta que salen de ${n}.` : `Compralo el <b>${diaSem(e.compra)}</b>, con wifi, antes de cruzar. Si lo comprás mucho antes, vence durante el viaje.`}</div>
    <div class="small mute">Se compra ${donde(E)}${k.sms ? ` o con un SMS al ${k.sms[1]} que diga «${k.sms[0]}»` : ''}.${!o.casa && e.afuera ? ` Ese día ya están afuera: antes de viajar, preguntale a ${E.n} si te deja comprarlo desde ahí.` : ''}</div>`;
}
function paisHtml(t, v, e) {
  const c = celDe(t, v),
    pk = (c.pk || {})[e.pais],
    o = opcion(t, v, e),
    ok = celOk(t, v, e),
    d = `data-id="${e.pais}" data-v="${h(v)}"`,
    corta = pk && !packAlcanza(pk.dias, pk.desde, e.sale);
  return `<div class="fform"><div><b>${(PAISES[e.pais] || ['', '🌎'])[1]} ${h(paisN(e))}</b> <span class="small mute">del ${diaSem(e.entra)} al ${diaSem(e.sale)}</span> <span class="badge ${ok && !corta ? 'b-pagado">resuelto' : 'b-idea">' + (corta ? 'no alcanza' : 'falta resolver')}</span></div>
    ${
      pk
        ? `<div>📦 Pack${pk.gb ? ` de ${pk.gb} GB` : ''} por ${pk.dias} días, desde el ${diaSem(pk.desde)}. Vence el <b class="${corta ? 'neg' : ''}">${diaSem(vence(pk))}</b>.</div>${corta ? `<div class="neg">Salen de ${h(paisN(e))} el ${diaSem(e.sale)}: va a hacer falta otro.</div>` : ''}
      <div class="row"><button data-a="celPack" ${d}>Cambiar</button><button class="ghost" data-a="celPackNo" ${d}>Quitar</button></div>`
        : `${opcionHtml(t, v, e)}${o.est === 'empresa' || o.est === 'gigas' ? '' : `<div class="row"><button data-a="celPack" ${d}>📦 Anotar un pack</button>${o.est === 'plan' && o.ok ? '' : `<button data-a="celOk" ${d} class="${ok ? 'on' : ''}" aria-pressed="${ok}">${ok ? '✓ Resuelto' : 'Ya está resuelto'}</button>`}</div>`}`
    }</div>`;
}
const modoTx = (c) => (c.modo === 'abono' ? `con factura${c.gb ? `, ${c.gb} GB` : ''}` : 'con recarga');
function tabRoaming(t) {
  const es = estadias(t);
  if (!es.length)
    return '<div class="card mute">En este viaje no hay cruces a otro país. Aparecen solos cuando cargan un tramo entre dos países.</div>';
  const emps = [...new Set(celQuien(t).map((v) => celDe(t, v).emp))].map((k) => EMPRESAS[k]).filter(Boolean),
    red = emps.flatMap((E) => es.map((e) => (E.red || {})[e.pais]).filter(Boolean)),
    ayuda = emps.filter((E) => E.ayuda),
    peru = es.some((e) => e.pais === 'peru'),
    pares = es.filter((e) => e.afuera && e.it.tipo !== 'avion');
  return `<p class="mute">Cómo tener internet en cada país del viaje. Cada persona carga su empresa y acá ve qué tiene y qué le conviene comprar.</p>
    <div class="colum">${celQuien(t)
      .map((v) => {
        const c = celDe(t, v),
          E = EMPRESAS[c.emp];
        return `<div class="card salas"><h2>📱 ${h(v)}</h2>
          <div class="row"><span class="grow">${c.emp ? `<b>${E ? E.n : 'Otra empresa'}</b>, ${modoTx(c)}` : 'Todavía sin empresa'}</span><button class="${c.emp ? '' : 'primary'}" data-a="celEmp" data-v="${h(v)}">${c.emp ? 'Cambiar' : 'Elegir empresa'}</button></div>
          ${es.map((e) => paisHtml(t, v, e)).join('')}
          ${E ? `<div>${enlace(E.web, `Ver precios de hoy en ${E.n}`)}</div>` : ''}</div>`;
      })
      .join('')}
    <div class="card salas"><h2>Cómo prenderlo</h2><ul>
      <li><b>Android:</b> Configuración › Conexiones o Redes móviles › Roaming de datos. En algunos figura como «Itinerancia de datos».</li>
      <li><b>iPhone:</b> Configuración › Red celular › Opciones › Roaming de datos.</li>
      <li>Préndanlo al cruzar y reinicien el celular. La red se deja en automática.</li>
      ${red.map((x) => `<li>${x}</li>`).join('')}
      ${pares.length ? `<li>Cerca de la frontera, el celular puede tomar la red del otro país. Al cruzar por ${pares.map((e) => h(e.por)).join(' y ')}, miren qué red figura antes de usar datos.</li>` : ''}
      ${ayuda.map((E) => `<li>Ayuda de ${E.n} desde el exterior: <a href="tel:${E.ayuda.replace(/ /g, '')}">${E.ayuda}</a>.</li>`).join('')}</ul></div>
    <div class="card salas"><h2>Para gastar menos</h2><ul>
      <li><b>Un solo pack puede alcanzar:</b> quien lo tiene comparte internet con el resto. Gasta más batería y, si se separan, el resto queda sin datos.</li>
      <li>Apaguen las copias de fotos y las actualizaciones con datos móviles. Bajen los mapas con wifi.</li>
      <li>Usen «Preparar ahora» en <button class="ghost" data-a="tab" data-id="offline">Usar sin internet</button> antes de salir.</li>
      ${peru ? '<li><b>Chip peruano:</b> en noviembre, uno de Claro Perú con 10 GB por 30 días salía unos 35 soles. Pregunten si lo registran con DNI o piden pasaporte.</li>' : ''}
      <li>Si sacan el chip argentino, los SMS del banco no llegan. Si el celular acepta dos líneas, dejen las dos.</li></ul></div></div>
    <p class="small mute">Revisado el 27/12/2026. Planes de Claro y de Movistar, y packs de Movistar y de Tuenti: en sus webs. Packs de Claro y todo lo de Personal: en ${enlace('https://chipv.com.ar/roaming/peru/', 'ChipV')}, que vende eSIM. Los precios de los packs son de entre agosto y noviembre: confírmenlos antes de comprar.</p>`;
}

/* ---- Avisos arriba de todo: una semana antes de salir y en cada cruce ---- */
function avisosCel(ts) {
  const f = hoy(),
    ir = (t) => `<button data-a="celVer" data-t="${t.id}">Ver cómo</button>`;
  return ts
    .map((t) => {
      const es = estadias(t),
        cruce = es.filter((e) => f >= e.compra && f <= e.entra);
      let r = cruce
        .map((e) => {
          const q = celFaltan(t, e),
            d = nDias(f, e.cruce);
          return `<div class="card aviso ${q.length ? '' : 'ya'} row"><span class="grow">📶 <b>${d === 1 ? 'Mañana salen para' : d === 0 ? 'Hoy salen para' : 'Hoy entran a'} ${h(paisN(e))}.</b> ${
            q.length
              ? `${t.viajeros.length ? `Falta resolver internet para ${q.map(h).join(' y ')}` : 'Falta resolver internet'}: háganlo con wifi, antes de cruzar.`
              : 'Internet está resuelto: al cruzar, prendan «Roaming de datos» y reinicien el celular.'
          }</span>${ir(t)}</div>`;
        })
        .join('');
      const n = es.length ? nDias(f, es[0].compra) : 0,
        fal = es.filter((e) => celFaltan(t, e).length);
      if (n > 0 && n <= 7 && fal.length)
        r += `<div class="card aviso row"><span class="grow">📶 <b>Falta resolver internet para ${nombres(fal.map((e) => h(paisN(e))))}.</b> Miren en casa qué incluye cada empresa: afuera es más difícil.</span>${ir(t)}</div>`;
      return r;
    })
    .join('');
}

/* ---- Calendario: la víspera de cada cruce, a las 19, y una semana antes de salir si falta algo ---- */
function celLinea(t, v, e) {
  const pk = (celDe(t, v).pk || {})[e.pais],
    o = opcion(t, v, e),
    q = t.viajeros.length ? v + ': ' : '';
  if (pk) return `${q}pack de ${pk.dias} días, vence el ${diaSem(vence(pk))}.`;
  if (celOk(t, v, e)) return `${q}resuelto.`;
  return `${q}${o.est === 'pack' ? `comprar ${packTx(o.pack)} de ${o.E.n}` : o.est === 'plan' ? `confirmar ${donde(o.E)} que el abono lo incluye` : 'falta resolver'}.`;
}
function celEventos(t) {
  const es = estadias(t);
  if (!es.length) return [];
  const r = es.map((e) => ({
    id: `${t.id}-cel-${e.pais}`,
    ini: `${e.compra}T19:00:00`,
    ciudad: e.por,
    tit: `Mañana salen para ${paisN(e)}: internet del celular`,
    det: `${celQuien(t)
      .map((v) => celLinea(t, v, e))
      .join(' ')} Al cruzar, prendan «Roaming de datos» y reinicien el celular.`,
  }));
  const fal = es.filter((e) => celFaltan(t, e).length);
  if (fal.length)
    r.unshift({
      id: `${t.id}-cel`,
      ini: `${addDays(es[0].compra, -6)}T10:00:00`,
      ciudad: es[0].por,
      tit: `Resolver internet del celular para ${nombres(fal.map(paisN))}`,
      det: 'En la app: Más › Celular y roaming.',
    });
  return r;
}

/* ---- Revisor: packs que vencen antes de salir del país ---- */
const celRevisar = (t) =>
  estadias(t)
    .filter((e) => e.sale >= hoy())
    .flatMap((e) =>
      celQuien(t)
        .map((v) => ({ v, e, pk: (celDe(t, v).pk || {})[e.pais] }))
        .filter(({ pk }) => pk && !packAlcanza(pk.dias, pk.desde, e.sale)),
    )
    .map(({ v, e, pk }) => ({
      tx: `El pack de internet ${t.viajeros.length ? `de ${v} ` : ''}para ${paisN(e)} vence el ${diaSem(vence(pk))}, y salen de ahí ${vence(pk) === e.sale ? 'ese mismo día' : 'el ' + diaSem(e.sale)}.`,
      por: `Son ${pk.dias} días desde el ${fDate(pk.desde)}. Después se queda sin internet o pagando por consumo.`,
    }));

/* ---- Acciones ---- */
const celDato = (t, v) => {
  t.cel = t.cel || {};
  return (t.cel[v] = t.cel[v] || {});
};
/* La lista «Antes de salir» y esta pantalla comparten la marca prep.chip: true si la tildaron a mano, 'cel' si salió de lo cargado acá.
   La de mano vale para todos, así que antes de cambiar algo se pasa a cada persona */
function celAntes(t) {
  if ((t.prep || {}).chip !== true) return;
  t.prep = { ...t.prep, chip: false };
  estadias(t).forEach((e) => celQuien(t).forEach((v) => (celDato(t, v).ok = { ...celDe(t, v).ok, [e.pais]: true })));
}
function celSync(t) {
  const es = estadias(t);
  t.prep = { ...t.prep, chip: es.length > 0 && es.every((e) => !celFaltan(t, e).length) ? 'cel' : false };
}
const A_CEL = {
  celVer(d) {
    abrirViaje(d.t, 'roaming');
  },
  celEmp(d) {
    const t = trip(),
      c = celDe(t, d.v);
    openForm(
      t.viajeros.length ? `Celular de ${d.v}` : 'Mi celular',
      [
        {
          k: 'emp',
          l: 'Empresa',
          type: 'select',
          opts: [...Object.entries(EMPRESAS).map(([k, E]) => [k, E.n]), ['otra', 'Otra']],
          def: 'personal',
        },
        {
          k: 'modo',
          l: '¿Cómo se paga?',
          type: 'select',
          opts: [
            ['abono', 'Con factura todos los meses'],
            ['recarga', 'Con recarga (prepago, o Control, Blue y Mix de Personal)'],
          ],
          def: 'abono',
        },
        { k: 'gb', l: 'Gigas del abono, si es con factura', type: 'number', ph: 'Ej. 4' },
      ],
      c,
      (o) => {
        celAntes(t);
        const x = celDato(t, d.v);
        const gb = o.modo === 'abono' ? o.gb || null : null,
          otra = !!x.emp && (x.emp !== o.emp || x.modo !== o.modo);
        // Con otra empresa u otro abono hay que resolverlo de nuevo; los packs son de la línea anterior
        if (otra || (x.emp && x.gb !== gb)) delete x.ok;
        if (otra) delete x.pk;
        Object.assign(x, { emp: o.emp, modo: o.modo, gb });
        celSync(t);
      },
      '<p class="small mute">La empresa y los gigas figuran en la factura o en la app de tu línea.</p>',
    );
    return false;
  },
  celOk(d) {
    const t = trip();
    celAntes(t);
    const c = celDato(t, d.v),
      ok = { ...c.ok };
    if (ok[d.id]) delete ok[d.id];
    else ok[d.id] = true;
    c.ok = ok;
    celSync(t);
  },
  celPack(d) {
    const t = trip(),
      e = estadias(t).find((x) => x.pais === d.id),
      pk = (celDe(t, d.v).pk || {})[d.id],
      o = opcion(t, d.v, e),
      k = o.est === 'pack' ? o.pack : {};
    openForm(
      `Pack para ${paisN(e)}`,
      [
        { k: 'dias', l: 'Cuántos días dura', type: 'number', req: 1, half: 1 },
        { k: 'gb', l: 'Gigas (opcional)', type: 'number', half: 1 },
        { k: 'desde', l: 'Desde qué día corre', type: 'date', req: 1 },
      ],
      pk || { dias: k.dias, gb: k.gb, desde: hoy() > e.compra ? hoy() : o.casa ? e.casa : e.compra },
      (x) => {
        celAntes(t);
        const c = celDato(t, d.v);
        c.pk = { ...c.pk, [d.id]: { dias: Math.max(1, Math.round(x.dias)), gb: x.gb, desde: x.desde } };
        celSync(t);
        return () =>
          globo(
            packAlcanza(c.pk[d.id].dias, x.desde, e.sale)
              ? `✓ Alcanza: vence el ${diaSem(vence(c.pk[d.id]))}.`
              : `⚠️ No alcanza: vence el ${diaSem(vence(c.pk[d.id]))} y salen el ${diaSem(e.sale)}.`,
          );
      },
      `<p class="small mute">En ${h(paisN(e))} van a estar del ${diaSem(e.entra)} al ${diaSem(e.sale)}. Si vence antes, la app avisa.</p>`,
    );
    return false;
  },
  celPackNo(d) {
    const t = trip();
    celAntes(t);
    const c = celDato(t, d.v),
      pk = { ...c.pk };
    delete pk[d.id];
    c.pk = pk;
    if (c.ok) delete c.ok[d.id];
    celSync(t);
  },
};

export { A_CEL, avisosCel, celEventos, celRevisar, estadias, tabRoaming };

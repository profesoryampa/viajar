/* Resumen del viaje en PDF: itinerario, lo que falta resolver y presupuesto. Se arma en el dispositivo, sin internet ni librerías. */
import { itemPrice, sorted, totals } from './calculos';
import { listaPrep } from './ciudad';
import { URBANO, llegada } from './conexiones';
import { nochesTx } from './dias';
import { partesDe } from './escalas';
import { $, TIPOS, trip } from './estado';
import { fDate, fLong, fmt, hoy, nDias } from './fechas';
import { enHoras, espera, openForm } from './formularios';
import { fronTexto } from './fronteras';
import { diaSem, fIso, hm, horaSale, hospHoras, hospSalir, hospViajes } from './hospedaje';
import { Pasaje } from './pasaje';
import { chkFaltan, nombres, sepFaltan } from './pasajeros';
import { aeroDe, agDe } from './reservas';
import { revGraves } from './revisor';
import { Traslados } from './traslados';
import { alertas, globo, viajes } from './uso';

const Pdf = (() => {
  // Anchos de Helvetica normal y negrita, del espacio al ~
  const W = [
    [
      278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278,
      278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611,
      722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
      556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
    ],
    [
      278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333,
      333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722,
      667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611,
      611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
    ],
  ];
  const CP = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '›': 155 };
  // Solo letras que la fuente tiene: las flechas pasan a › y los emojis se quitan
  const limpio = (s) =>
    [
      ...String(s ?? '')
        .normalize('NFC')
        .replace(/→/g, '›')
        .replace(/≈/g, 'aprox.')
        .replace(/−/g, '-')
        .replace(/[\u00a0\u202f\u2009]/g, ' '),
    ]
      .filter((c) => CP[c] || (c >= ' ' && c <= '~') || (c >= '¡' && c <= 'ÿ'))
      .join('')
      .replace(/ {2,}/g, ' ')
      .trim();
  const ancho = (s, z, b) =>
    ([...s].reduce((a, c) => {
      const k = c.normalize('NFD').charCodeAt(0) - 32;
      return a + (c === '—' ? 1000 : W[b ? 1 : 0][k] || 556);
    }, 0) *
      z) /
    1000;
  const cod = (s) =>
    [...s].map((c) => (c === '(' || c === ')' || c === '\\' ? '\\' + c : String.fromCharCode(CP[c] || c.charCodeAt(0)))).join('');
  function partir(s, z, b, max) {
    const L = [];
    let l = '';
    for (let p of limpio(s).split(' ')) {
      while (ancho(p, z, b) > max) {
        let k = p.length;
        while (k > 1 && ancho(p.slice(0, k), z, b) > max) k--;
        if (l) {
          L.push(l);
          l = '';
        }
        L.push(p.slice(0, k));
        p = p.slice(k);
      }
      const n = l ? l + ' ' + p : p;
      if (ancho(n, z, b) > max) {
        L.push(l);
        l = p;
      } else l = n;
    }
    if (l) L.push(l);
    return L;
  }
  const AN = 595,
    AL = 842,
    M = 42,
    TINTA = '.12 .16 .2',
    GRIS = '.38 .43 .48',
    COL = { tinta: TINTA, gris: GRIS, verde: '.02 .42 .37', rojo: '.72 .13 .13', blanco: '1 1 1' };
  function nuevo() {
    const pags = [];
    let p, y;
    const hoja = () => {
      p = [];
      pags.push(p);
      y = M;
    };
    hoja();
    const D = {
      AN,
      M,
      util: AN - 2 * M,
      get y() {
        return y;
      },
      set y(v) {
        y = v;
      },
      ancho,
      partir,
      txt(s, x, yy, z = 10, o = {}) {
        s = limpio(s);
        p.push(
          `BT /F${o.b ? 2 : 1} ${z} Tf ${COL[o.c || 'tinta']} rg ${(o.der ? x - ancho(s, z, o.b) : x).toFixed(2)} ${(AL - yy).toFixed(2)} Td (${cod(s)}) Tj ET`,
        );
      },
      caja(x, yy, w, a, c) {
        p.push(`${c} rg ${x} ${(AL - yy - a).toFixed(2)} ${w} ${a} re f`);
      },
      marco(x, yy, l) {
        p.push(`.4 .45 .5 RG .8 w ${x} ${(AL - yy - l).toFixed(2)} ${l} ${l} re S`);
      },
      linea(yy) {
        p.push(`.82 .85 .87 RG .6 w ${M} ${(AL - yy).toFixed(2)} m ${AN - M} ${(AL - yy).toFixed(2)} l S`);
      },
      lugar(a) {
        if (y + a > AL - 52) {
          hoja();
          return true;
        }
        return false;
      },
      fin(pie, titulo) {
        pags.forEach((q, i) => {
          p = q;
          D.txt(pie, M, AL - 26, 8, { c: 'gris' });
          D.txt(`Página ${i + 1} de ${pags.length}`, AN - M, AL - 26, 8, { c: 'gris', der: true });
        });
        const O = [
          '<< /Type /Catalog /Pages 2 0 R /Lang (es-AR) >>',
          `<< /Type /Pages /Kids [${pags.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${pags.length} >>`,
          ...['Helvetica', 'Helvetica-Bold'].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`),
          `<< /Title (${cod(limpio(titulo))}) /Producer (Viajar gasolero) >>`,
        ];
        pags.forEach((q, i) => {
          const s = q.join('\n');
          O.push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${AN} ${AL}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`,
            `<< /Length ${s.length} >>\nstream\n${s}\nendstream`,
          );
        });
        let r = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
        const pos = O.map((o, i) => {
            const k = r.length;
            r += `${i + 1} 0 obj\n${o}\nendobj\n`;
            return k;
          }),
          x = r.length;
        r += `xref\n0 ${O.length + 1}\n0000000000 65535 f \n${pos.map((k) => String(k).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${O.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF`;
        return Uint8Array.from(r, (c) => c.charCodeAt(0));
      },
    };
    return D;
  }
  return { nuevo };
})();

const sinHtml = (x) => {
  const d = document.createElement('div');
  d.innerHTML = x;
  return d.textContent.replace(/\s+/g, ' ').trim();
};
const nomItem = (it) =>
  it.clase === 'tramo' ? `${it.origen} → ${it.destino}` : it.clase === 'hospedaje' ? `Hospedaje en ${it.ciudad}` : it.nombre;
// Todo lo que falta resolver, junto: lo que no cierra, y lo de cada pasaje, hospedaje o actividad
function pendientesDe(t) {
  const f = hoy(),
    r = revGraves(t).map((x) => ({ g: 'Para corregir', tx: x.tx, mal: x.n === 'rojo' })),
    L = [];
  for (const it of sorted(t.items)) {
    if ((it.fecha && (it.fechaFin || it.fecha) < f) || (it.clase === 'tramo' && URBANO.includes(it.tipo))) continue;
    const a = alertas(t, it).slice();
    if (it.clase === 'tramo' && it.hora && it.estado === 'idea') a.unshift('Falta comprar el pasaje');
    if (it.clase === 'hospedaje' && !a.length && it.estado === 'idea')
      a.push(it.codigo ? 'Falta confirmar la reserva' : 'Falta elegir y reservar');
    if (it.clase === 'hospedaje' && it.estado !== 'idea' && !it.direccion) a.push('Falta la dirección');
    if (it.estado === 'reservado') a.push('Falta pagar');
    if (it.sep && sepFaltan(it, 'precio').length && !it.opciones.length) a.push(`Falta el precio de ${nombres(sepFaltan(it, 'precio'))}`);
    else if (it.estado === 'pagado' && !it.opciones.length && !it.sep) a.push('Falta cargar cuánto costó');
    // un lugar para visitar sin precio cargado no tiene nada que reservar
    if (it.clase === 'actividad' && it.estado === 'idea' && !(it.lug && !it.opciones.length))
      a.push(it.eqDe ? 'Falta pagarlo' : 'Falta reservar o pagar');
    if (a.length) L.push({ g: 'Por reserva', it, tx: nomItem(it), sub: a.join(' · ') });
  }
  const pr =
    f <= (t.desde || f)
      ? listaPrep(t)
          .filter((x) => !(t.prep || {})[x[0]])
          .map((x) => ({ g: 'Para preparar antes de salir', tx: sinHtml(x[1]) }))
      : [];
  return [...r, ...L, ...pr];
}
// Traslados y horarios con un tope de tiempo: si no hay conexión, sale igual con lo que se sabe
async function datosPdf(t) {
  const R = {},
    corte = new Promise((r) => setTimeout(r, 15000)),
    todo = (async () => {
      for (const it of sorted(t.items)) {
        try {
          if (it.clase === 'tramo' && !URBANO.includes(it.tipo) && it.hora) R[it.id] = await Traslados.calcular(t, it);
          else if (it.clase === 'hospedaje' && it.fecha && it.fechaFin) {
            const { a, s } = hospViajes(t, it),
              x = (R[it.id] = {});
            if (a) x.e = await Traslados.alHospedaje(a, it);
            if (s && horaSale(s)) x.r = await Traslados.calcular(t, s.hora ? s : { ...s, hora: horaSale(s) });
          }
        } catch {}
      }
    })();
  await Promise.race([todo, corte]);
  return { ...R };
}
// En el PDF no hay emojis: el del transporte se cambia por su nombre
const MEDIO_TX = { avion: 'avión', bus: 'bus', tren: 'tren', barco: 'barco' };
const sinEmoji = (x) => {
  for (const [k, v] of Object.entries(TIPOS)) {
    const e = v.split(' ')[0],
      w = MEDIO_TX[k] || 'viaje';
    x = x
      .replace(new RegExp('(^|[.] )' + e + ' ', 'g'), `$1El ${w} `)
      .split(e + ' ')
      .join(w + ' ');
  }
  return x;
};
function lineasPdf(t, it, x, op) {
  const L = [],
    p = itemPrice(t, it),
    o = p && p.o,
    add = (tx, c = 'gris') => tx && L.push({ tx, c });
  if (it.clase === 'tramo') {
    const l = llegada(it),
      a = aeroDe(it),
      ps = partesDe(it);
    add(
      [
        TIPOS[it.tipo].replace(/^\S+ /, ''),
        o && (it.opciones.length === 1 || !p.est) ? o.proveedor : a && a.n,
        l.hora && it.hora ? `llega ${l.fecha > it.fecha ? 'el ' + diaSem(l.fecha) + ' ' : ''}a las ${l.hora}` : '',
        !it.hora && it.est ? `horario estimado, llegaría ${l.fecha > it.fecha ? 'el ' + diaSem(l.fecha) + ' ' : ''}a las ${it.est.l}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
    ps.forEach((q) =>
      add(
        `${diaSem(q.fs)}, ${q.sale || '—'} ${q.de} → ${q.llega || '—'} ${q.a}${q.cod ? ' · ' + q.cod : ''}${q.esc && espera(q.esc) != null ? ` · espera de ${enHoras(espera(q.esc))}` : ''}`,
      ),
    );
    if (x && x.salir && !x.pegado)
      add(
        `Salir a más tardar a las ${hm(x.salir)}${fIso(x.salir) < it.fecha ? ' del ' + diaSem(fIso(x.salir)) : ''} hacia ${x.est.txt}, unos ${enHoras(x.min)} en auto.`,
        'tinta',
      );
    else if (x === undefined && it.hora && !URBANO.includes(it.tipo) && it.fecha) {
      const d = hospSalir(it).d;
      add(`Salir aprox. a las ${hm(d)}${fIso(d) < it.fecha ? ' del ' + diaSem(fIso(d)) : ''} (sin calcular el traslado).`, 'tinta');
    }
    const c = Traslados.checkin(it);
    if (c && !c.hecho)
      add(
        c.abierto
          ? `El check-in ya está abierto${chkFaltan(t, it).length ? ': falta ' + nombres(chkFaltan(t, it)) : ''}.`
          : `Check-in: abre el ${diaSem(fIso(c.abre))}${c.soloDia ? '' : ' a las ' + hm(c.abre)}.`,
      );
    fronTexto(t, it).forEach((l) => add(l, 'tinta'));
    if (it.eq) add(`Equipaje: mochila${it.eq.mano ? ` + ${it.eq.mano} de mano` : ''}${it.eq.bod ? ` + ${it.eq.bod} de bodega` : ''}.`);
  } else if (it.clase === 'hospedaje') {
    if (o && (it.opciones.length === 1 || !p.est)) add(o.proveedor, 'tinta');
    add(it.direccion);
    if (it.fecha && it.fechaFin) {
      const d = document.createElement('div');
      d.innerHTML = hospHoras(t, it, x && x.r, x && x.e);
      d.querySelectorAll('.inout>div').forEach((q, i) => {
        const [, dia, hora, ...no] = [...q.children].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
        add(`${i ? 'Salida' : 'Ingreso'}: ${dia}, ${hora}`, 'tinta');
        no.forEach((n) => add(sinEmoji(n)));
      });
    }
  } else add([it.hora, it.direccion || it.ciudad].filter(Boolean).join(' · '));
  if (op.cod && it.sep)
    it.sep.forEach((s) =>
      add(
        `${s.id}: ` +
          [
            s.codigo ? `reserva ${s.codigo}` : 'falta el número de reserva',
            s.agNom || s.agCod ? `agencia ${[s.agNom, s.agCod].filter(Boolean).join(' ')}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        'verde',
      ),
    );
  else if (op.cod) {
    add(
      [it.codigo ? `Reserva ${it.codigo}` : '', it.agNom || it.agCod ? `Agencia ${[it.agNom, it.agCod].filter(Boolean).join(' ')}` : '']
        .filter(Boolean)
        .join(' · '),
      'verde',
    );
  }
  const ag = agDe(it);
  if (ag && ag.tel) add(`Teléfono de la agencia: ${ag.tel} (${ag.hs}).`);
  if (it.notas) add('Notas: ' + it.notas);
  return L;
}
async function armarPdf(t, op) {
  const X = await datosPdf(t),
    D = Pdf.nuevo(),
    pen = pendientesDe(t),
    { M, util } = D,
    its = sorted(t.items).filter((x) => !x.eqDe);
  const titulo = (tx, sub) => {
    D.lugar(80);
    D.y += 16;
    D.caja(M, D.y, util, 24, '.02 .42 .37');
    D.txt(tx, M + 10, D.y + 16.5, 12, { b: 1, c: 'blanco' });
    if (sub) D.txt(sub, M + util - 10, D.y + 16.5, 9.5, { c: 'blanco', der: true });
    D.y += 34;
  };
  const parr = (tx, x, z, o, w) => {
    for (const l of D.partir(tx, z, o && o.b, w)) {
      D.lugar(z + 4);
      D.txt(l, x, D.y + z, z, o);
      D.y += z + 3.5;
    }
  };
  parr(t.nombre, M, 22, { b: 1 }, util);
  parr(
    [
      t.desde
        ? `${diaSem(t.desde)} al ${fDate(t.hasta, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`
        : 'Sin fechas',
      t.viajeros.length ? t.viajeros.join(', ') : '',
    ]
      .filter(Boolean)
      .join(' · '),
    M,
    11,
    { c: 'gris' },
    util,
  );
  const vs = viajes(t);
  if (vs.length) parr([vs[0].origen, ...vs.map((x) => x.destino)].join(' → '), M, 11, { b: 1, c: 'verde' }, util);

  titulo('Itinerario', `${vs.filter((x) => x.hora).length} de ${vs.length} viajes con horario`);
  let dia = null;
  const X0 = M + 58,
    WT = util - 58;
  if (!its.length) parr('Todavía no hay nada cargado.', M, 10, { c: 'gris' }, util);
  for (const it of its) {
    const p = itemPrice(t, it),
      pr = p && op.plata ? fmt(p.monto, p.moneda) + (p.est && it.opciones.length > 1 ? ' (desde)' : '') : '',
      est =
        it.estado === 'pagado' ? 'Pagado' : it.estado === 'reservado' ? 'Reservado' : it.clase === 'tramo' ? 'Sin comprar' : 'Sin reservar';
    const L = lineasPdf(t, it, X[it.id], op).flatMap((l) => D.partir(l.tx, 9.5, 0, WT).map((tx) => ({ ...l, tx }))),
      der = [pr, est].filter(Boolean).join(' · '),
      T = D.partir(nomItem(it), 11.5, 1, WT - D.ancho(der, 9.5, 1) - 12),
      nd = (it.fecha || '') !== dia;
    const salto = D.lugar(T.length * 15 + L.length * 13 + (nd ? 30 : 0) + 10);
    if (nd || salto) {
      dia = it.fecha || '';
      D.caja(M, D.y, util, 18, '.9 .95 .94');
      const n = dia ? fLong(dia) : 'Sin fecha';
      D.txt(n[0].toUpperCase() + n.slice(1) + (nd ? '' : ' (sigue)'), M + 8, D.y + 12.8, 10, { b: 1, c: 'verde' });
      D.y += 25;
    }
    D.txt(it.clase === 'hospedaje' ? 'Dormir' : it.hora || (it.est ? '~' + it.est.s : '—'), M + 8, D.y + 11, 10.5, { b: 1 });
    D.txt(der, M + util, D.y + 11, 9.5, { b: 1, c: /^Sin/.test(est) ? 'rojo' : 'verde', der: true });
    T.forEach((l) => {
      D.txt(l, X0, D.y + 11, 11.5, { b: 1 });
      D.y += 15;
    });
    L.forEach((l) => {
      D.lugar(13);
      D.txt(l.tx, X0, D.y + 9, 9.5, { c: l.c });
      D.y += 13;
    });
    D.y += 9;
  }

  titulo('Pendientes', pen.length ? `${pen.length} por resolver` : '');
  if (!pen.length) parr('No queda nada pendiente en lo que está cargado.', M, 10.5, {}, util);
  const grupo = (tx) => {
      D.y += 4;
      D.txt(tx, M, D.y + 11, 10.5, { b: 1, c: 'verde' });
      D.y += 19;
    },
    pre = pen.filter((x) => x.g.startsWith('Para preparar'));
  let g = '';
  for (const x of pen.filter((x) => !pre.includes(x))) {
    // en el mismo renglón si entra: qué es y qué falta
    const hn = x.it && x.it.clase === 'hospedaje' && x.it.fecha && x.it.fechaFin ? nDias(x.it.fecha, x.it.fechaFin) : 0,
      tx =
        x.tx +
        (hn > 0
          ? ` (del ${diaSem(x.it.fecha)} al ${diaSem(x.it.fechaFin)}, ${nochesTx(hn)})`
          : x.it && x.it.fecha
            ? ` (${diaSem(x.it.fecha)})`
            : ''),
      fu = x.it || x.mal,
      a = D.partir(tx, 10, fu, util - 20),
      w = D.ancho(a[a.length - 1], 10, fu) + 8,
      junto = x.sub && D.partir(x.sub, 9.5, 0, 1e4)[0],
      b = junto && w + D.ancho(junto, 9.5, 0) <= util - 20 ? null : x.sub ? D.partir(x.sub, 9.5, 0, util - 20) : [];
    D.lugar(a.length * 14 + (b ? b.length * 13 : 0) + 4 + (x.g !== g ? 24 : 0));
    if (x.g !== g) {
      g = x.g;
      grupo(g);
    }
    D.marco(M + 2, D.y + 2.5, 8.5);
    a.forEach((l) => {
      D.txt(l, M + 20, D.y + 10.5, 10, { b: fu, c: x.mal ? 'rojo' : 'tinta' });
      D.y += 14;
    });
    if (b)
      b.forEach((l) => {
        D.txt(l, M + 20, D.y + 9, 9.5, { c: 'gris' });
        D.y += 13;
      });
    else D.txt(junto, M + 20 + w, D.y - 3.5, 9.5, { c: 'gris' });
    D.y += 3;
  }
  if (pre.length) {
    const f = Math.ceil(pre.length / 2),
      an = util / 2;
    D.lugar(f * 16 + 30);
    grupo(pre[0].g);
    pre.forEach((x, k) => {
      const cx = M + (k < f ? 0 : an),
        cy = D.y + (k % f) * 16;
      D.marco(cx + 2, cy + 2.5, 8.5);
      D.txt(D.partir(x.tx, 10, 0, an - 26)[0], cx + 20, cy + 10.5, 10);
    });
    D.y += f * 16;
  }

  if (op.plata && (t.presupuesto || totals(t).total)) {
    const T = totals(t),
      m = (v) => fmt(v, t.moneda),
      F = [
        ['Previsto en total', T.total],
        ['Ya pagado', T.pagado],
        ['Falta pagar', T.total - T.pagado],
      ];
    if (t.presupuesto)
      F.push(
        ['Presupuesto del viaje', t.presupuesto],
        [t.presupuesto < T.total ? 'Se pasan por' : 'Queda libre', Math.abs(t.presupuesto - T.total)],
      );
    D.lugar(130 + F.length * 18);
    titulo('Presupuesto');
    F.forEach(([a, b]) => {
      D.txt(a, M, D.y + 11, 10.5);
      D.txt(m(b), M + util, D.y + 11, 10.5, { b: 1, der: true });
      D.y += 18;
      D.linea(D.y - 3);
    });
    const sp = its.filter((x) => !itemPrice(t, x) && !(x.clase === 'tramo' && URBANO.includes(x.tipo))).length,
      no = [
        sp ? `No incluye ${sp} ${sp > 1 ? 'reservas o pasajes' : 'reserva o pasaje'} sin precio cargado.` : '',
        T.sin ? `Hay ${T.sin} importe${T.sin > 1 ? 's' : ''} sin convertir por falta de cotización.` : '',
      ]
        .filter(Boolean)
        .join(' ');
    if (no) {
      D.y += 4;
      parr(no, M, 9.5, { c: 'gris' }, util);
    }
  }
  D.y += 10;
  D.lugar(40);
  parr(
    `Las horas de salida, los traslados y los horarios marcados como estimados o con ~ son orientativos: confirmen con cada empresa y alojamiento.${op.cod && its.some((x) => x.codigo || x.agCod) ? ' Este archivo tiene códigos de reserva: no lo compartan con cualquiera.' : ''}`,
    M,
    9,
    { c: 'gris' },
    util,
  );
  return D.fin(
    `Viajar gasolero · ${t.nombre} · hecho el ${fDate(hoy(), { day: 'numeric', month: 'short', year: 'numeric' })}`,
    `Resumen ${t.nombre}`,
  );
}
const A_PDF = {
  pdf() {
    const t = trip();
    if (!t) return false;
    openForm(
      'Descargar resumen en PDF',
      [
        { k: 'cod', l: 'Incluir los códigos de reserva', type: 'checkbox', def: true },
        { k: 'plata', l: 'Incluir precios y presupuesto', type: 'checkbox', def: true },
      ],
      {},
      (o) => () => {
        globo('📄 Armando el PDF, puede tardar unos segundos…');
        armarPdf(t, o)
          .then((b) => {
            const a = document.createElement('a'),
              u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
            a.href = u;
            a.download = `resumen-${
              Pasaje.canon(t.nombre)
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'viaje'
            }.pdf`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(u), 60000);
            globo('✓ PDF listo: quedó en Descargas.');
          })
          .catch((e) => {
            console.error(e);
            globo('No pude armar el PDF. Prueben de nuevo.');
          });
      },
    );
    const b = $('#dlg form button.primary');
    if (b) b.textContent = 'Descargar PDF';
    return false;
  },
};

export { A_PDF };

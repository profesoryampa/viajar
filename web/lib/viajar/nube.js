/* Sincronización con la base de datos.
   - Cada dispositivo trabaja sobre su copia: la app funciona sin internet y los cambios se envían al volver la conexión.
   - Cada viaje tiene un número de versión. Si otra persona guardó antes, se traen sus cambios, se combinan y se reintenta.
   - Nunca se borra una copia local por un error: solo si el servidor dice que ese viaje fue borrado.
   S.comp[id] = {v: última versión en común, base: su contenido, docs: versión de los archivos, rol} */
import { sesion } from './sesion';
import { combinar, sinRepetidos, volcar } from './combinar';
import { jj, paraNube } from './comparar';
import { Docs } from './docs';
import { $, S, V, guardarLocal, h, ponerAlGuardar, uidViaje } from './estado';
import { olvidarRevision } from './revisor';
import { globo } from './uso';
import { render } from './vistas';

async function pedir(ruta, { metodo = 'GET', cuerpo, limite = 20000 } = {}) {
  const a = new AbortController(),
    k = setTimeout(() => a.abort(), limite);
  try {
    const r = await fetch('/api/' + ruta, {
      method: metodo,
      cache: 'no-store',
      signal: a.signal,
      ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo), headers: { 'content-type': 'application/json' } }),
    });
    let j = null;
    try {
      j = await r.json();
    } catch {}
    return { ok: r.ok, codigo: r.status, j };
  } finally {
    clearTimeout(k);
  }
}
class ErrorNube extends Error {
  constructor(r) {
    super((r.j && r.j.error) || 'Error ' + r.codigo);
    this.codigo = r.codigo;
  }
}
const exigir = (r) => {
  if (!r.ok) throw new ErrorNube(r);
  return r.j;
};

const Nube = (() => {
  let estado = 'va',
    detalle = '',
    enCurso = false,
    otra = false,
    reloj = 0,
    urgente = false,
    reintento = 0,
    pendRender = false,
    soltar = null;
  const esEjemplo = (t) => /\(ejemplo\)$/.test(t.nombre);
  const comp = (id) => (S.comp || {})[id];
  const cambio = (t) => !comp(t.id) || !comp(t.id).v || jj(paraNube(t)) !== comp(t.id).base;
  const TEXTOS = {
    ok: '☁️ Guardado en la nube',
    va: '☁️ Guardando…',
    off: '📴 Sin conexión: se guarda acá y se envía después',
    mal: '⚠️ No pude guardar en la nube: reintento en un momento',
    sesion: '🔒 La sesión venció: <a href="/ingresar">volvé a ingresar</a> para guardar en la nube',
  };
  const CORTOS = { off: '📴 Sin conexión', mal: '⚠️ Sin guardar', sesion: '🔒 Ingresar' }; // en el encabezado, solo si algo falla
  const texto = () => TEXTOS[estado] + (estado === 'mal' && detalle ? ` (${h(detalle)})` : '');
  const pinta = (e) => {
    if (e === 'sesion' && estado !== e && !$('#nubeAviso').textContent.includes('🔒')) globo(`<span>${TEXTOS.sesion}</span>`);
    estado = e;
    document.querySelectorAll('#nubeEst').forEach((x) => {
      x.innerHTML = texto();
    });
    if (e === 'va') return; // mientras guarda, el encabezado queda como estaba
    const a = $('#nubeAviso');
    a.hidden = e === 'ok';
    a.textContent = CORTOS[e] || '';
    a.href = e === 'sesion' ? '/ingresar' : '/cuenta';
  };
  const escribiendo = () => $('#dlg').open || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  const mostrar = () => {
    olvidarRevision();
    if (escribiendo()) pendRender = true;
    else {
      pendRender = false;
      render();
    }
  };

  // Los viajes traídos de la versión anterior tenían un identificador corto. El nuevo sale del viejo y de la persona:
  // importar dos veces la misma copia actualiza el viaje en lugar de duplicarlo.
  async function idNube(id) {
    if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) return id;
    const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sesion.usuario.id + ':' + id))).slice(0, 16);
    b[6] = (b[6] & 15) | 128;
    b[8] = (b[8] & 63) | 128;
    const x = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
    return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20)].join('-');
  }
  function cambiarId(t, id) {
    const v = t.id;
    if (v === id) return;
    t.id = id;
    if (V.tripId === v) V.tripId = id;
    if (S.ult === v) S.ult = id;
    for (const k of ['comp', 'offline'])
      if (S[k] && S[k][v]) {
        if (k === 'offline') S[k][id] = S[k][v];
        delete S[k][v];
      }
  }
  async function prepararIds() {
    for (const t of S.trips) cambiarId(t, await idNube(t.id));
    guardarLocal();
  }

  async function traer(id) {
    return exigir(await pedir('viajes/' + id));
  }
  function juntar(t, c, rem) {
    // incorpora lo que cambiaron los demás; dice si acá cambió algo
    const loc = paraNube(t),
      m = c.base ? combinar(JSON.parse(c.base), loc, rem.viaje) : combinar(null, rem.viaje, loc),
      llego = jj(m) !== jj(loc);
    if (llego) {
      const up = t.ultPago;
      volcar(t, m);
      if (up) t.ultPago = up;
      sinRepetidos(t);
    }
    c.v = rem.version;
    c.base = jj(rem.viaje);
    guardarLocal();
    return llego;
  }
  async function subir(t, version) {
    let llego = false;
    for (let n = 0; n < 6; n++) {
      const c = comp(t.id) || ((S.comp = S.comp || {})[t.id] = { v: 0, base: '', rol: 'dueno' });
      if (version !== c.v) {
        const rem = await traer(t.id);
        if (!S.trips.includes(t)) return llego;
        llego = juntar(t, c, rem) || llego;
        version = c.v;
      }
      const env = paraNube(t),
        js = jj(env);
      if (c.v && js === c.base) return llego;
      const r = await pedir('viajes/' + t.id, { metodo: 'PUT', cuerpo: { version: c.v, viaje: env } });
      if (r.ok) {
        if (!c.v) llego = true; // recién ahora está en la nube: se vuelve a dibujar, sin el aviso de que falta guardarlo
        c.v = r.j.version;
        c.base = js;
        guardarLocal();
        return llego;
      }
      if (r.codigo !== 409) throw new ErrorNube(r);
      version = r.j.version;
      await new Promise((x) => setTimeout(x, 150 + Math.random() * 400)); // otra persona guardó antes
    }
    throw new Error('hay muchos cambios a la vez');
  }
  async function archivos(t, version) {
    const c = comp(t.id),
      p = sesion.puente,
      base = `viajes/${t.id}/documentos`,
      ruta = (id) => `${t.id}/${id}`;
    let llego = false;
    if (!c || !p) return false;
    for (const b of (S.docBorrar || []).filter((b) => b.viaje === t.id)) {
      await p.borrarArchivo(ruta(b.id));
      const r = await pedir(`${base}/${b.id}`, { metodo: 'DELETE' });
      if (!r.ok && r.codigo !== 404) throw new ErrorNube(r);
      S.docBorrar = S.docBorrar.filter((x) => x !== b);
      guardarLocal();
      c.docs = -1;
    }
    for (const x of Docs.pendientes(t)) {
      if (x.sub !== 'datos') await p.subirArchivo(ruta(x.id), x.blob, x.tipo);
      exigir(
        await pedir(base, {
          metodo: 'POST',
          cuerpo: { id: x.id, item_id: x.item, nombre: x.nombre, tipo: x.tipo, tamano: x.blob.size, de_quien: x.q || null, agregado: x.t },
        }),
      );
      const y = Docs.get(x.id);
      if (y && (y.q || '') === (x.q || '')) await Docs.poner({ ...y, sub: 'si' });
      c.docs = -1;
    }
    if (c.docs === version) return llego;
    const j = exigir(await pedir(base)),
      hay = new Map(j.documentos.map((d) => [d.id, d]));
    let falta = false;
    for (const x of Docs.delViaje(t))
      if (x.sub === 'si' && !hay.has(x.id)) {
        await Docs.olvidar(x.id);
        llego = true;
      }
    for (const d of hay.values()) {
      if ((S.docBorrar || []).some((b) => b.id === d.id)) continue;
      const x = Docs.get(d.id);
      if (!x) {
        try {
          const blob = await p.bajarArchivo(ruta(d.id));
          await Docs.poner({
            id: d.id,
            item: d.item_id,
            nombre: d.nombre,
            tipo: d.tipo,
            blob: new Blob([blob], { type: d.tipo }),
            t: d.agregado,
            sub: 'si',
            ...(d.de_quien ? { q: d.de_quien } : {}),
          });
          llego = true;
        } catch {
          falta = true;
        }
      } else if (x.sub === 'si' && (x.q || '') !== (d.de_quien || '')) {
        await Docs.poner({ ...x, q: d.de_quien || '' });
        llego = true;
      }
    }
    if (!falta) {
      c.docs = j.version;
      guardarLocal();
    }
    return llego;
  }
  async function sincronizar() {
    if (enCurso) {
      otra = true;
      return;
    }
    enCurso = true;
    otra = urgente = false;
    clearTimeout(reintento);
    pinta('va');
    let llego = false,
      nuevo = 'ok';
    detalle = '';
    try {
      await prepararIds();
      for (const id of [...(S.borrar || [])]) {
        const r = await pedir('viajes/' + id, { metodo: 'DELETE' });
        if (!r.ok && r.codigo !== 404) throw new ErrorNube(r);
        S.borrar = S.borrar.filter((x) => x !== id);
        guardarLocal();
      }
      const j = exigir(await pedir('viajes'));
      if (j.usuario !== sesion.usuario.id) {
        sesion.puente.otraPersona();
        return;
      } // en este navegador ingresó otra cuenta
      const rem = new Map(j.viajes.map((x) => [x.id, x]));
      for (const id of Object.keys(S.comp || {})) {
        // ¿alguno dejó de estar?
        const x = rem.get(id),
          t = S.trips.find((t) => t.id === id);
        if (x && !x.borrado) {
          comp(id).rol = x.rol;
          continue;
        }
        if (t && x && x.borrado && !cambio(t)) {
          Docs.olvidarDe(t.items.map((i) => i.id));
          S.trips = S.trips.filter((y) => y !== t);
          if (V.tripId === id) {
            V.view = 'home';
            V.tripId = null;
            $('#dlg').close();
          }
          globo(`El viaje «${h(t.nombre)}» fue borrado.`);
        } else if (t) {
          cambiarId(t, uidViaje());
          t.nombre += ' (copia)';
          globo('Ya no tenés acceso a un viaje compartido: queda una copia tuya.');
        }
        delete S.comp[id];
        guardarLocal();
        llego = true;
      }
      for (const x of rem.values()) {
        if (x.borrado || S.trips.some((t) => t.id === x.id)) continue;
        const r = await traer(x.id);
        if ((S.borrar || []).includes(x.id) || S.trips.some((t) => t.id === x.id)) continue;
        S.trips.push(r.viaje);
        (S.comp = S.comp || {})[x.id] = { v: r.version, base: jj(r.viaje), rol: x.rol };
        guardarLocal();
        llego = true;
      }
      for (const t of S.trips.filter((t) => !esEjemplo(t))) {
        const x = rem.get(t.id);
        try {
          llego = (await subir(t, x && !x.borrado ? x.version : 0)) || llego;
          if (S.trips.includes(t)) llego = (await archivos(t, x ? x.docs : 0)) || llego;
        } catch (e) {
          if (!e.codigo || e.codigo === 401 || e.codigo >= 500) throw e;
          nuevo = 'mal';
          detalle = e.message;
        } // un viaje con problemas no frena a los demás
      }
    } catch (e) {
      nuevo = e.codigo === 401 ? 'sesion' : navigator.onLine ? 'mal' : 'off';
      detalle = e.codigo ? e.message : '';
    } finally {
      enCurso = false;
    }
    if (llego) mostrar();
    pinta(nuevo);
    if (otra || (nuevo === 'ok' && S.trips.some((t) => !esEjemplo(t) && cambio(t)))) reintento = setTimeout(sincronizar, 500);
    else if (nuevo === 'mal') reintento = setTimeout(sincronizar, 20000);
  }
  return {
    comp,
    texto,
    sincronizar,
    idNube,
    guardado: (id) => !!(comp(id) && comp(id).v),
    deOtro: (id) => !!(comp(id) && comp(id).rol && comp(id).rol !== 'dueno'),
    aviso(ya) {
      if (ya) urgente = true; // no se pierde si enseguida se guarda otra cosa
      clearTimeout(reloj);
      reloj = setTimeout(() => {
        if (urgente || (S.borrar || []).length || S.trips.some((t) => !esEjemplo(t) && cambio(t))) sincronizar();
      }, 1200);
    },
    quitar(t) {
      // borra el viaje (si es propio) o deja de verlo (si es de otra persona)
      Docs.olvidarDe(t.items.map((i) => i.id));
      if (!comp(t.id)) return;
      if (comp(t.id).v) S.borrar = [...(S.borrar || []), t.id];
      delete S.comp[t.id];
    },
    arrancar() {
      ponerAlGuardar(() => this.aviso());
      sincronizar();
      const oir = () => {
          if (!soltar && sesion.puente) soltar = sesion.puente.escuchar(() => sincronizar());
        },
        callar = () => {
          if (soltar) {
            soltar();
            soltar = null;
          }
        };
      oir();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) callar();
        else {
          oir();
          sincronizar();
        }
      });
      addEventListener('online', sincronizar);
      addEventListener('offline', () => pinta('off'));
      setInterval(() => {
        if (!document.hidden && navigator.onLine) sincronizar();
      }, 120000); // por si se corta el aviso en vivo
      const listo = () => {
        if (pendRender && !escribiendo()) mostrar();
      };
      $('#dlg').addEventListener('close', () => setTimeout(listo));
      document.addEventListener('focusout', () => setTimeout(listo, 100));
    },
  };
})();

export { Nube, exigir, pedir };

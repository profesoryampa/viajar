/* Pasajes, reservas y tarjetas de embarque. Se guardan en el dispositivo (para verlos sin internet)
   y en el almacenamiento de Supabase (para que los vean quienes viajan). */
import { sesion } from './sesion';
import { S, save, uid } from './estado';
import { Nube } from './nube';

const TOPE_ARCHIVO = 15 * 1024 * 1024; // el mismo límite que tiene el depósito «documentos» en Supabase
const Docs = (() => {
  let db = null,
    lista = [];
  const abrir = () =>
    db ||
    (db = new Promise((ok, mal) => {
      const r = indexedDB.open('viajar-docs:' + sesion.usuario.id, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    }).catch((e) => {
      db = null;
      throw e;
    }));
  const op = async (modo, f) => {
    const d = await abrir();
    return new Promise((ok, mal) => {
      const t = d.transaction('docs', modo),
        r = f(t.objectStore('docs'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => mal(t.error);
    });
  };
  const de = (id) => lista.filter((x) => x.item === id).sort((a, b) => a.t - b.t);
  const viajeDe = (item) => S.trips.find((t) => t.items.some((i) => i.id === item));
  const poner = async (x) => {
    await op('readwrite', (s) => s.put(x));
    lista = [...lista.filter((y) => y.id !== x.id), x];
    return x;
  };
  const olvidar = async (id) => {
    await op('readwrite', (s) => s.delete(id));
    lista = lista.filter((x) => x.id !== id);
  }; // solo de este dispositivo
  return {
    de,
    poner,
    olvidar,
    get: (id) => lista.find((x) => x.id === id),
    // sub: falta = hay que subir el archivo; datos = cambió de quién es; si = está igual que en la nube
    pendientes: (t) => {
      const ids = new Set(t.items.map((i) => i.id));
      return lista.filter((x) => x.sub !== 'si' && ids.has(x.item));
    },
    delViaje: (t) => {
      const ids = new Set(t.items.map((i) => i.id));
      return lista.filter((x) => ids.has(x.item));
    },
    async cargar() {
      lista = await op('readonly', (s) => s.getAll());
    },
    async agregar(item, f, q = '') {
      if (de(item).some((x) => x.nombre === f.name && x.blob.size === f.size)) return null;
      if (f.size > TOPE_ARCHIVO) throw new Error('tamaño');
      const x = await poner({
        id: uid() + uid(),
        item,
        nombre: f.name || 'pasaje',
        tipo: f.type,
        blob: new Blob([await f.arrayBuffer()], { type: f.type }),
        t: Date.now(),
        sub: 'falta',
        ...(q ? { q } : {}),
      });
      Nube.aviso(true);
      return x;
    },
    async duenio(id, q) {
      const x = lista.find((x) => x.id === id);
      if (!x) return;
      await poner({ ...x, q, sub: x.sub === 'si' ? 'datos' : x.sub });
      Nube.aviso(true);
    },
    async quitar(id) {
      const x = lista.find((x) => x.id === id),
        t = x && viajeDe(x.item);
      await olvidar(id);
      if (x && t && x.sub !== 'falta') {
        S.docBorrar = [...(S.docBorrar || []), { viaje: t.id, id }];
        save();
        Nube.aviso(true);
      }
    },
    quitarDe(ids) {
      for (const x of lista.filter((x) => ids.includes(x.item))) this.quitar(x.id).catch(() => {});
    },
    olvidarDe(ids) {
      for (const x of lista.filter((x) => ids.includes(x.item))) olvidar(x.id).catch(() => {});
    },
  };
})();

export { Docs, TOPE_ARCHIVO };

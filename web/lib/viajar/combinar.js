/* ---- Combinar cambios: base = última versión en común ---- */
import { jj } from './comparar';
import { cargado } from './recorrido';
import { sinT } from './uso';

const conId = (a) => Array.isArray(a) && a.every((x) => x && typeof x === 'object' && x.id);
function combinar(b, l, r) {
  if (jj(l) === jj(r) || jj(r) === jj(b)) return l;
  if (jj(l) === jj(b)) return r;
  if (conId(l) && conId(r) && (l.length || r.length)) {
    const B = new Map((conId(b) ? b : []).map((x) => [x.id, x])),
      L = new Map(l.map((x) => [x.id, x])),
      R = new Map(r.map((x) => [x.id, x])),
      orden = (a) =>
        a
          .map((x) => x.id)
          .filter((i) => L.has(i) && R.has(i) && B.has(i))
          .join();
    const uno = (i) => {
      const x = L.get(i),
        y = R.get(i),
        z = B.get(i);
      if (x && y) return combinar(z, x, y);
      if (x) return z && jj(x) === jj(z) ? null : x;
      return z ? null : y;
    }; // lo borrado de un lado se borra, salvo que del otro lo hayan cambiado
    const [p, s] = orden(l) === orden(conId(b) ? b : []) ? [r, l] : [l, r];
    return [...new Set([...p, ...s].map((x) => x.id))].map(uno).filter(Boolean);
  }
  const ob = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (ob(l) && ob(r)) {
    const o = {};
    for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
      const v = combinar(ob(b) ? b[k] : undefined, l[k], r[k]);
      if (v !== undefined) o[k] = v;
    }
    return o;
  }
  return l; // los dos cambiaron el mismo dato: queda el de quien sincroniza último
}
// Copia los datos nuevos sobre los objetos existentes, para no romper un formulario abierto
function volcar(dst, src) {
  for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
  for (const k of Object.keys(src)) {
    const a = dst[k],
      b = src[k];
    if (conId(a) && conId(b)) {
      const m = new Map(a.map((x) => [x.id, x]));
      dst[k] = b.map((x) => {
        const y = m.get(x.id);
        if (!y) return x;
        volcar(y, x);
        return y;
      });
    } else if (jj(a) !== jj(b)) dst[k] = b;
  }
}
function sinRepetidos(t) {
  // si dos personas cambian el recorrido a la vez pueden crear el mismo tramo vacío
  const v = new Set();
  t.items = t.items.filter((i) => {
    if (!i.auto || cargado(i)) return true;
    const k = [i.clase, i.par, sinT(i.origen), sinT(i.destino), sinT(i.ciudad)].join('|');
    if (v.has(k) || t.items.some((o) => o !== i && o.par && o.par === i.par && o.clase === i.clase && cargado(o))) return false;
    v.add(k);
    return true;
  });
}

export { combinar, sinRepetidos, volcar };

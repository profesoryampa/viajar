// Lo que queda guardado en el dispositivo de cada persona, para que la app abra y funcione sin internet.
import { jj, paraNube } from '@/lib/viajar/comparar';

export type Usuario = { id: string; correo: string };
const CLAVE = 'viajar.usuario';
const datosDe = (id: string) => 'viajar.v1:' + id;
const archivosDe = (id: string) => 'viajar-docs:' + id;

export function usuarioGuardado(): Usuario | null {
  try {
    const u = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    return u?.id ? u : null;
  } catch {
    return null;
  }
}
export const recordarUsuario = (u: Usuario) => localStorage.setItem(CLAVE, JSON.stringify(u));
export const olvidarUsuario = () => localStorage.removeItem(CLAVE);

type Viaje = { id: string; nombre: string };
type Datos = { trips?: Viaje[]; comp?: Record<string, { base: string }>; borrar?: string[]; docBorrar?: unknown[] };

/** ¿Hay algo que todavía no llegó a la base de datos? */
export async function hayCambiosSinEnviar(id: string): Promise<boolean> {
  let s: Datos;
  try {
    s = JSON.parse(localStorage.getItem(datosDe(id)) || '{}');
  } catch {
    return false;
  }
  if (s.borrar?.length || s.docBorrar?.length) return true;
  const viajes = (s.trips ?? []).filter((t) => !/\(ejemplo\)$/.test(t.nombre));
  if (viajes.some((t) => jj(paraNube(t)) !== s.comp?.[t.id]?.base)) return true;
  return (await archivos(id)).some((x) => x.sub !== 'si');
}

function archivos(id: string): Promise<{ sub?: string }[]> {
  return new Promise((listo) => {
    const r = indexedDB.open(archivosDe(id), 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' });
    r.onerror = () => listo([]);
    r.onsuccess = () => {
      const pedido = r.result.transaction('docs').objectStore('docs').getAll();
      pedido.onsuccess = () => {
        r.result.close();
        listo(pedido.result);
      };
      pedido.onerror = () => listo([]);
    };
  });
}

/** Al cerrar la sesión no queda nada de la persona en el navegador. */
export async function limpiarDispositivo(id: string) {
  olvidarUsuario();
  localStorage.removeItem(datosDe(id));
  for (const nombre of [archivosDe(id), 'viajar-mapas']) indexedDB.deleteDatabase(nombre);
  if ('caches' in window) await caches.delete('viajar-datos');
}

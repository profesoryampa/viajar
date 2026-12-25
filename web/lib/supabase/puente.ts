import { olvidarUsuario } from '@/lib/dispositivo';
import { navegador } from './navegador';

/** Lo que la app hace directo con Supabase, sin pasar por la API: archivos adjuntos y avisos en vivo. */
export function crearPuente() {
  const sb = navegador();
  const deposito = () => sb.storage.from('documentos');
  const controlar = (error: { message: string; status?: number } | null) => {
    if (error) throw Object.assign(new Error('un archivo no se pudo guardar'), { codigo: error.status, causa: error.message });
  };
  return {
    async subirArchivo(ruta: string, archivo: Blob, tipo: string) {
      controlar((await deposito().upload(ruta, archivo, { contentType: tipo, upsert: true })).error);
    },
    async borrarArchivo(ruta: string) {
      controlar((await deposito().remove([ruta])).error);
    },
    async bajarArchivo(ruta: string): Promise<Blob> {
      const { data, error } = await deposito().download(ruta);
      controlar(error);
      return data as Blob;
    },
    /** Llama a `avisar` cada vez que alguien guarda un viaje compartido. Devuelve cómo dejar de escuchar. */
    escuchar(avisar: () => void) {
      const canal = sb
        .channel('viajes')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'viajes' }, () => avisar())
        .subscribe();
      return () => void sb.removeChannel(canal);
    },
    /** En este navegador ingresó otra cuenta desde otra pestaña: se vuelve a abrir la app con la nueva. */
    otraPersona() {
      olvidarUsuario();
      location.reload();
    },
  };
}
export type Puente = ReturnType<typeof crearPuente>;

/* Quién está usando la app y cómo hablar con Supabase desde el navegador.
   components/Aplicacion.tsx lo completa antes de cargar el resto de los módulos. */
export const sesion = {
  /** @type {{ id: string, correo: string } | null} */
  usuario: null,
  /** @type {import('@/lib/supabase/puente').Puente | null} */
  puente: null,
};

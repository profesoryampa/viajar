import { conPersona, datos, esUuid, responder } from '@/lib/api';

type Fila = { rol: string; persona: { id: string; nombre: string; correo: string | null } };

/** Quiénes tienen acceso al viaje. */
export const GET = conPersona<{ id: string }>(async ({ supabase, params }) => {
  const filas = datos(
    await supabase
      .from('viaje_miembros')
      .select('rol, persona:perfiles (id, nombre, correo)')
      .eq('viaje_id', esUuid(params.id))
      .order('desde')
      .returns<Fila[]>(),
  ) as Fila[];
  return responder({ personas: filas.map(({ rol, persona }) => ({ ...persona, rol })) });
});

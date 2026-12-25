import { conPersona, datos, esUuid, responder } from '@/lib/api';

/** Crea un enlace de invitación de un solo uso. El código se ve solamente en esta respuesta. */
export const POST = conPersona<{ id: string }>(async ({ supabase, params }) =>
  responder({ codigo: datos(await supabase.rpc('crear_invitacion', { p_viaje: esUuid(params.id) })) }, 201),
);

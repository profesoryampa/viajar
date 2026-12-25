import { conPersona, datos, ErrorApi, esUuid, responder } from '@/lib/api';

/** Quita a alguien del viaje. La base solo se lo permite a quien lo creó. */
export const DELETE = conPersona<{ id: string; persona: string }>(async ({ supabase, params }) => {
  const quitadas = datos(
    await supabase
      .from('viaje_miembros')
      .delete()
      .eq('viaje_id', esUuid(params.id))
      .eq('persona_id', esUuid(params.persona))
      .select('persona_id'),
  );
  if (!quitadas.length) throw new ErrorApi(403, 'No tenés permiso para hacer eso');
  return responder({ ok: true });
});

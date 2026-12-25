import { conPersona, datos, esUuid, responder } from '@/lib/api';

export const DELETE = conPersona<{ id: string; documento: string }>(async ({ supabase, params }) => {
  datos(await supabase.from('documentos').delete().eq('viaje_id', esUuid(params.id)).eq('id', params.documento));
  return responder({ ok: true });
});

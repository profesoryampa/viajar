import { conPersona, cuerpo, datos, ErrorApi, responder } from '@/lib/api';

/** Acepta una invitación: suma a la persona al viaje. */
export const POST = conPersona(async ({ pedido, supabase }) => {
  const { codigo } = await cuerpo(pedido);
  const viaje = typeof codigo === 'string' && datos(await supabase.rpc('aceptar_invitacion', { p_codigo: codigo }));
  if (!viaje) throw new ErrorApi(404, 'El enlace ya se usó o venció. Pedí uno nuevo.');
  return responder({ viaje });
});

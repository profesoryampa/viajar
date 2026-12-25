import { conPersona, cuerpo, datos, ErrorApi, esUuid, responder } from '@/lib/api';

type Parametros = { id: string };

/** El viaje completo: {version, viaje}. */
export const GET = conPersona<Parametros>(async ({ supabase, params }) => {
  const r = datos(await supabase.rpc('leer_viaje', { p_id: esUuid(params.id) }));
  if (!r) throw new ErrorApi(404, 'El viaje no existe o ya no tenés acceso');
  return responder(r);
});

/** Guarda el viaje completo. Responde 409 con la versión actual si otra persona guardó antes. */
export const PUT = conPersona<Parametros>(async ({ pedido, supabase, params }) => {
  const { version, viaje } = await cuerpo(pedido);
  if (!Number.isInteger(version) || !viaje || (viaje as { id?: unknown }).id !== params.id)
    throw new ErrorApi(400, 'El pedido está incompleto');
  const r = datos(await supabase.rpc('guardar_viaje', { p_id: esUuid(params.id), p_version: version, p_viaje: viaje }));
  return responder({ version: r.version }, r.guardado ? 200 : 409);
});

/** Borra el viaje si es propio; si es de otra persona, deja de verlo. */
export const DELETE = conPersona<Parametros>(async ({ supabase, params }) => {
  datos(await supabase.rpc('quitar_viaje', { p_id: esUuid(params.id) }));
  return responder({ ok: true });
});

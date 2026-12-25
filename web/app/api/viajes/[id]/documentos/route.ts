import { conPersona, cuerpo, datos, ErrorApi, esUuid, responder } from '@/lib/api';

type Parametros = { id: string };

/** Los archivos adjuntos del viaje. El contenido se baja directo de Supabase Storage. */
export const GET = conPersona<Parametros>(async ({ supabase, params }) => {
  const r = datos(await supabase.rpc('listar_documentos', { p_viaje: esUuid(params.id) }));
  if (!r) throw new ErrorApi(404, 'El viaje no existe o ya no tenés acceso');
  return responder(r);
});

/** Anota un archivo que ya se subió a Storage, o cambia de quién es. */
export const POST = conPersona<Parametros>(async ({ pedido, supabase, params }) => {
  const d = await cuerpo(pedido);
  datos(
    await supabase.from('documentos').upsert({
      viaje_id: esUuid(params.id),
      id: d.id,
      item_id: d.item_id,
      nombre: String(d.nombre ?? '').slice(0, 300),
      tipo: d.tipo,
      tamano: d.tamano,
      de_quien: d.de_quien ?? null,
      agregado: new Date(Number(d.agregado) || Date.now()).toISOString(),
    }),
  );
  return responder({ ok: true });
});

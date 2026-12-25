import { conPersona, cuerpo, datos, ErrorApi, responder } from '@/lib/api';

export const GET = conPersona(async ({ supabase, yo }) =>
  responder(datos(await supabase.from('perfiles').select('nombre, correo').eq('id', yo).single())),
);

/** Cambia el nombre que ven las demás personas. */
export const PATCH = conPersona(async ({ pedido, supabase, yo }) => {
  const nombre = String((await cuerpo(pedido)).nombre ?? '').trim();
  if (!nombre || nombre.length > 80) throw new ErrorApi(400, 'Poné un nombre de hasta 80 letras');
  datos(await supabase.from('perfiles').update({ nombre }).eq('id', yo));
  return responder({ nombre });
});

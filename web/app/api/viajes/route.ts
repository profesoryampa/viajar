import { conPersona, datos, responder } from '@/lib/api';

/** Los viajes de la persona, con el número de versión de cada uno. */
export const GET = conPersona(async ({ supabase, yo }) => responder({ usuario: yo, viajes: datos(await supabase.rpc('listar_viajes')) }));

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_CLAVE, SUPABASE_URL } from './config';

/** Supabase desde el servidor, con la sesión de quien hace el pedido. Hay que crear uno por pedido. */
export async function servidor() {
  const galletas = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_CLAVE, {
    cookies: {
      getAll: () => galletas.getAll(),
      setAll: (nuevas) => nuevas.forEach(({ name, value, options }) => galletas.set(name, value, options)),
    },
  });
}

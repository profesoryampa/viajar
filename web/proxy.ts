import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { configurado, SUPABASE_CLAVE, SUPABASE_URL } from '@/lib/supabase/config';

// Antes de cada pedido a la API renueva la sesión si está por vencer.
// El permiso se controla en cada ruta (lib/api.ts) y en la base de datos: esto solo mantiene la sesión viva.
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });
  if (!configurado) return respuesta;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_CLAVE, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(nuevas, encabezados) {
        nuevas.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        nuevas.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
        // Impiden que una respuesta con la sesión de alguien quede guardada en un servidor intermedio
        Object.entries(encabezados).forEach(([k, v]) => respuesta.headers.set(k, v));
      },
    },
  });
  await supabase.auth.getClaims();
  return respuesta;
}

export const config = { matcher: '/api/:path*' };

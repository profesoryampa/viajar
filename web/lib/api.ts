import { isAuthRetryableFetchError, type PostgrestError } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { configurado } from './supabase/config';
import { servidor } from './supabase/servidor';

/** Un error con mensaje para la persona y su código HTTP. */
export class ErrorApi extends Error {
  constructor(
    public codigo: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export const responder = (datos: unknown, status = 200) =>
  Response.json(datos, { status, headers: { 'cache-control': 'private, no-store' } });

const PROPIOS = ['22023', 'P0002']; // errores que escribe nuestra base, con un mensaje pensado para mostrar
/** Devuelve los datos de una consulta, o traduce el error de la base. */
export function datos<T>({ data, error }: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (!error) return data as NonNullable<T>;
  const c = error.code ?? '';
  if (c === 'P0002') throw new ErrorApi(404, error.message);
  if (c === '42501') throw new ErrorApi(403, 'No tenés permiso para hacer eso');
  if (c.startsWith('PGRST30')) throw new ErrorApi(401, 'La sesión venció');
  if (/^2[23]/.test(c)) throw new ErrorApi(400, PROPIOS.includes(c) ? error.message : 'Hay un dato que la base no acepta');
  throw error;
}

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export function esUuid(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, 'No existe');
  return id;
}

export async function cuerpo(pedido: Request): Promise<Record<string, unknown>> {
  if (Number(pedido.headers.get('content-length') ?? 0) > 4_000_000) throw new ErrorApi(413, 'Son demasiados datos');
  const j: unknown = await pedido.json().catch(() => null);
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new ErrorApi(400, 'El pedido está incompleto');
  return j as Record<string, unknown>;
}

type Contexto<P> = { pedido: NextRequest; params: P; supabase: Awaited<ReturnType<typeof servidor>>; yo: string };
/** Envuelve una ruta de la API: exige haber ingresado y convierte los errores en respuestas. */
export function conPersona<P>(ruta: (c: Contexto<P>) => Promise<Response>) {
  return async (pedido: NextRequest, { params }: { params: Promise<P> }): Promise<Response> => {
    try {
      if (!configurado) throw new ErrorApi(503, 'Falta configurar Supabase');
      const supabase = await servidor();
      const { data, error } = await supabase.auth.getClaims();
      // Que Supabase no responda no significa que la sesión haya vencido
      if (error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500)) throw new ErrorApi(503, 'Supabase no responde');
      if (!data?.claims.sub) throw new ErrorApi(401, 'Hay que ingresar');
      return await ruta({ pedido, params: await params, supabase, yo: data.claims.sub });
    } catch (e) {
      if (e instanceof ErrorApi) return responder({ error: e.message }, e.codigo);
      console.error(e);
      return responder({ error: 'La base de datos no respondió bien' }, 500);
    }
  };
}

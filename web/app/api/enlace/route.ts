import { conPersona, cuerpo, ErrorApi, responder } from '@/lib/api';
import { deGoogle, seAbre } from '@/lib/viajar/enlace';

const VENCIDO = 'Ese enlace no lleva a ningún lugar. Cópienlo otra vez desde Google Maps';

/** Abre un enlace corto de «Compartir» de Google Maps y devuelve el largo, que dice qué lugar es. No lee la página: solo adónde lleva. */
export const POST = conPersona(async ({ pedido }) => {
  const { url } = await cuerpo(pedido);
  let u = typeof url === 'string' && url.length < 2000 ? URL.parse(url) : null;
  for (let paso = 0; u && paso < 5; paso++) {
    if (!seAbre(u)) throw new ErrorApi(400, 'Ese enlace no es de Google Maps');
    let r: Response;
    try {
      r = await fetch(u, { method: 'HEAD', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(6000) });
    } catch {
      throw new ErrorApi(503, 'Google Maps no respondió. Prueben de nuevo en un rato');
    }
    const sigue = r.headers.get('location');
    if (!sigue) throw r.status === 429 || r.status >= 500 ? new ErrorApi(503, 'Google Maps no respondió') : new ErrorApi(404, VENCIDO);
    u = URL.parse(sigue, u);
    const g = u && deGoogle(u.href);
    if (u && g && !('corto' in g) && !('vacio' in g)) return responder({ url: u.href });
  }
  throw new ErrorApi(404, VENCIDO);
});

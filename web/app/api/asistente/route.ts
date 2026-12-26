import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { conPersona, cuerpo, datos, ErrorApi, responder } from '@/lib/api';
import { ESQUEMA, pedido, revisar, SISTEMA } from '@/lib/viajar/explicar';
import { ARCHIVO, abrir, armar, vigente } from '@/lib/viajar/micros';

export const maxDuration = 60;

let red: Promise<ReturnType<typeof abrir>> | undefined;
const leerRed = () =>
  (red ??= readFile(path.join(process.cwd(), 'public', ARCHIVO), 'utf8')
    .then((x) => abrir(JSON.parse(x)))
    .catch((e) => {
      red = undefined;
      throw e;
    }));

const nombre = (x: unknown) => {
  const s = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '';
  if (!s || s.length > 120) throw new ErrorApi(400, 'Falta desde dónde o hasta dónde van');
  return s;
};

/** Explica con IA un recorrido ya calculado. Se rearma acá con los datos oficiales: del dispositivo no se acepta texto del recorrido. */
export const POST = conPersona(async ({ pedido: req, supabase }) => {
  const j = await cuerpo(req);
  if (!process.env.ANTHROPIC_API_KEY) throw new ErrorApi(503, 'Falta cargar la clave de Claude (ANTHROPIC_API_KEY) en el servidor');
  const de = nombre(j.de),
    a = nombre(j.a),
    personas = Math.min(20, Math.max(1, Math.trunc(Number(j.personas)) || 1)),
    R = await leerRed();
  let ida, vuelta;
  try {
    const rehacer = (s: unknown) => {
      const x = s as Parameters<typeof armar>[1];
      if (!vigente(R, x.cuando)) throw new Error('fecha');
      return armar(R, x);
    };
    ida = rehacer(j.ida);
    vuelta = j.vuelta ? rehacer(j.vuelta) : null;
  } catch {
    throw new ErrorApi(400, 'El recorrido cambió: vuelvan a calcularlo');
  }

  const uso = await supabase.rpc('usar_asistente');
  if (uso.error?.code === 'PGRST202')
    throw new ErrorApi(503, 'Falta agregar el tope diario en Supabase (archivo 20261226000000_asistente.sql)');
  const quedan = datos(uso) as number | null;
  if (quedan === null) throw new ErrorApi(429, 'Ya usaron las 15 explicaciones de hoy. Mañana se renuevan');

  let r;
  try {
    r = await new Anthropic({ timeout: 50_000, maxRetries: 0 }).beta.messages.create({
      model: 'claude-opus-5-6',
      max_tokens: 8000,
      system: SISTEMA,
      messages: [{ role: 'user', content: pedido({ de, a, personas, ida, vuelta }) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA } },
      // Si el modelo rechaza un pedido por error, lo resuelve otro modelo en la misma llamada
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
  } catch (e) {
    console.error('asistente', e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
      throw new ErrorApi(503, 'La clave de Claude no sirve: hay que revisarla en el servidor');
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message))
      throw new ErrorApi(503, 'La cuenta de Claude no tiene crédito para usar la IA');
    throw new ErrorApi(503, 'La IA no respondió. Prueben de nuevo en un rato');
  }
  const tx = r.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  let guia = null;
  if (r.stop_reason === 'end_turn') {
    try {
      guia = revisar(JSON.parse(tx), { ida, vuelta });
    } catch {}
  }
  if (!guia) {
    console.error('asistente: respuesta descartada', r.stop_reason);
    throw new ErrorApi(502, 'La explicación no coincidía con el recorrido y la descarté. Sigan los pasos calculados o prueben otra vez');
  }
  return responder({ guia, quedan });
});

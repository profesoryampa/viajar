import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_CLAVE, SUPABASE_URL } from './config';

/** Supabase desde el navegador. La librería reutiliza siempre la misma conexión. */
export const navegador = () => createBrowserClient(SUPABASE_URL, SUPABASE_CLAVE);

// Las dos son públicas: la clave «publishable» solo permite lo que autorizan las políticas de la base de datos.
// La clave secreta (service_role) no se usa en esta app y no tiene que estar en ningún archivo.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_CLAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const configurado = Boolean(SUPABASE_URL && SUPABASE_CLAVE);

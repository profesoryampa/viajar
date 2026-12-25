// Una base PostgreSQL en memoria (PGlite) con lo mínimo que Supabase trae hecho, para probar la migración sin instalar nada.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const carpeta = new URL('../migrations/', import.meta.url);

export async function crearBase() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage; grant usage on schema storage to anon, authenticated, service_role;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
    alter table storage.objects enable row level security; grant all on storage.objects to authenticated, anon;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    create publication supabase_realtime;
  `);
  for (const f of readdirSync(carpeta).sort()) await db.exec(readFileSync(new URL(f, carpeta), 'utf8'));

  /** Ejecuta una consulta como la haría la API: con el rol y la persona de la sesión. */
  const como = (persona, sql, valores = []) =>
    db.transaction(async (t) => {
      await t.query(`select set_config('request.jwt.claim.sub', $1, true)`, [persona || '']);
      await t.exec(`set local role ${persona ? 'authenticated' : 'anon'}`);
      return (await t.query(sql, valores)).rows;
    });
  const crearPersona = async (correo) =>
    (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [correo])).rows[0].id;
  return { db, como, crearPersona };
}

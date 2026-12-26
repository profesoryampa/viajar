-- Asistente de recorridos: tope diario de explicaciones por persona, para que el gasto de la IA no se dispare.
-- Se ejecuta una sola vez, después del esquema inicial. No toca los viajes.
begin;

create table privado.asistente_uso (
  persona_id uuid    not null references auth.users (id) on delete cascade,
  dia        date    not null,
  usos       integer not null check (usos > 0),
  primary key (persona_id, dia)
);
alter table privado.asistente_uso enable row level security;
revoke all on privado.asistente_uso from public, anon, authenticated;

-- Anota un uso y devuelve cuántos quedan hoy, o null si ya no quedan. El tope no se recibe: se cambia acá.
create function privado.usar_asistente() returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  tope constant integer := 15;
  yo uuid := (select auth.uid());
  d date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  van integer;
begin
  if yo is null then raise exception 'Hay que ingresar' using errcode = '42501'; end if;
  delete from privado.asistente_uso where persona_id = yo and dia < d - 30;
  insert into privado.asistente_uso as u (persona_id, dia, usos) values (yo, d, 1)
    on conflict (persona_id, dia) do update set usos = u.usos + 1 where u.usos < tope
    returning u.usos into van;
  return tope - van;
end $$;

create function public.usar_asistente() returns integer
language sql volatile security invoker set search_path = '' as $$ select privado.usar_asistente() $$;

revoke execute on function public.usar_asistente(), privado.usar_asistente() from public, anon;
grant execute on function public.usar_asistente(), privado.usar_asistente() to authenticated;

commit;

notify pgrst, 'reload schema';

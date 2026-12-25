-- Viajar gasolero: esquema de la base de datos (Supabase / PostgreSQL)
--
-- Cómo está organizado
--   perfiles        una fila por persona con cuenta
--   viajes          datos generales de cada viaje y su número de versión
--   viaje_miembros  quién puede ver y cambiar cada viaje
--   invitaciones    enlaces de un solo uso para sumar a otra persona
--   paradas         el recorrido: ciudades en orden, con sus noches
--   items           tramos, hospedajes y actividades
--   opciones        precios comparados de cada tramo u hospedaje
--   reservas        código de reserva por persona, si compraron por separado
--   gastos          lo que van gastando
--   documentos      pasajes y reservas adjuntos (el archivo está en Storage)
--
-- Reglas generales
--   * Todas las tablas tienen seguridad por filas (RLS): cada persona accede solo a los viajes de los que es parte.
--   * La app lee y guarda el viaje entero con leer_viaje() y guardar_viaje(). Guardar es una sola transacción:
--     o queda todo o no cambia nada.
--   * Cada dato conocido tiene su columna. Lo que no tiene columna, o no se puede representar exacto
--     (una fecha vacía, por ejemplo), queda en «extra»: lo que se lee es siempre igual a lo que se guardó.
--
-- Se puede ejecutar una sola vez, en un proyecto nuevo.

begin;

-- Funciones internas: este esquema no se publica en la API
create schema privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, service_role;

------------------------------------------------------------------------------------------------------------
-- Tablas
------------------------------------------------------------------------------------------------------------

create table public.perfiles (
  id      uuid primary key references auth.users (id) on delete cascade,
  nombre  text not null default '' check (length(nombre) <= 80),
  correo  text,
  creado  timestamptz not null default now()
);

create table public.viajes (
  id           uuid primary key,
  nombre       text not null check (length(trim(nombre)) between 1 and 200),
  desde        date,
  hasta        date,
  viajeros     text[] not null default '{}',
  presupuesto  numeric,                          -- total del viaje
  presupuesto_durante numeric,                   -- lo que piensan gastar mientras viajan
  moneda       text,
  salida       text,                             -- ciudad de donde salen
  ciudades     text[] not null default '{}',     -- agregadas a mano, además de las del recorrido
  notas_ciudad jsonb not null default '{}' check (jsonb_typeof(notas_ciudad) = 'object'),  -- {"Lima": "texto"}
  preparacion  jsonb,                            -- lista de cosas para preparar que ya marcaron
  ruta         jsonb,                            -- otros datos del recorrido; null = todavía no lo armaron
  extra        jsonb not null default '{}',
  version      integer not null default 1,       -- sube con cada guardado
  version_docs integer not null default 0,       -- sube con cada cambio en los archivos
  creado_por   uuid default auth.uid() references auth.users (id) on delete set null,
  creado       timestamptz not null default now(),
  cambiado_por uuid default auth.uid() references auth.users (id) on delete set null,
  cambiado     timestamptz not null default now(),
  borrado      timestamptz                       -- papelera: el viaje deja de verse, pero se puede recuperar
);
comment on column public.viajes.version is 'Evita que un dispositivo pise lo que guardó otro. Si se cambia algo a mano, hay que sumarle 1 para que los dispositivos se enteren.';

create table public.viaje_miembros (
  viaje_id   uuid not null references public.viajes (id) on delete cascade,
  persona_id uuid not null references public.perfiles (id) on delete cascade,
  rol        text not null default 'editor' check (rol in ('dueno', 'editor')),
  desde      timestamptz not null default now(),
  primary key (viaje_id, persona_id)
);
create index on public.viaje_miembros (persona_id);

create table public.invitaciones (
  id          uuid primary key default gen_random_uuid(),
  viaje_id    uuid not null references public.viajes (id) on delete cascade,
  codigo_hash bytea not null unique,             -- el código en sí no se guarda
  creada_por  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creada      timestamptz not null default now(),
  vence       timestamptz not null default now() + interval '7 days',
  usada_por   uuid references auth.users (id) on delete set null,
  usada       timestamptz
);
create index on public.invitaciones (viaje_id);

create table public.paradas (
  viaje_id  uuid not null references public.viajes (id) on delete cascade,
  id        text not null,
  orden     integer not null,
  es_vuelta boolean not null default false,      -- el regreso a casa
  ciudad    text,
  noches    integer check (noches >= 0),         -- 0 = de paso; null = sin decidir
  medio     text,                                -- en qué se llega: avion, bus, …
  nocturno  boolean,
  fija      boolean,
  sale      text,
  dura      numeric,
  extra     jsonb not null default '{}',
  primary key (viaje_id, id)
);
create unique index una_vuelta_por_viaje on public.paradas (viaje_id) where es_vuelta;

create table public.items (
  viaje_id       uuid not null references public.viajes (id) on delete cascade,
  id             text not null,
  orden          integer not null,
  clase          text not null check (clase in ('tramo', 'hospedaje', 'actividad')),
  tipo           text,                           -- avion, bus, hostel, …
  origen         text,
  destino        text,
  ciudad         text,
  nombre         text,
  direccion      text,
  fecha          date,                           -- salida del tramo o ingreso al hospedaje
  fecha_fin      date,                           -- llegada del tramo o salida del hospedaje
  hora           time,
  hora_fin       time,
  hora_ingreso   time,                           -- desde qué hora recibe el alojamiento
  hora_salida    time,                           -- hasta qué hora se puede quedar
  estado         text check (estado in ('idea', 'reservado', 'pagado')),
  paga           text,                           -- antes o durante el viaje
  pagado_el      date,
  forma_pago     text,                           -- efectivo, débito, crédito
  cobro_monto    numeric,                        -- lo que se pagó en realidad
  cobro_moneda   text,
  por_persona    boolean,                        -- el precio es por persona
  elegida        text,                           -- id de la opción elegida
  codigo         text,                           -- código de reserva
  apellido       text,                           -- con qué apellido se busca la reserva
  agencia        text,
  agencia_codigo text,
  agencia_ojo    boolean,                        -- la agencia pide atención (cambios, datos)
  notas          text,
  lugar_salida   text,                           -- terminal o aeropuerto
  partida        text,                           -- de dónde salen hacia la terminal
  partida_lat    numeric,
  partida_lon    numeric,
  checkin        text,
  checkin_hecho  boolean,
  equipaje       jsonb,
  escalas        jsonb,
  parada         text,                           -- parada del recorrido que lo generó
  automatico     boolean,                        -- lo creó el recorrido y todavía no lo editaron
  extra          jsonb not null default '{}',
  primary key (viaje_id, id)
);
create index on public.items (viaje_id, fecha);

create table public.opciones (
  viaje_id  uuid not null,
  item_id   text not null,
  id        text not null,
  orden     integer not null,
  proveedor text,
  precio    numeric,
  moneda    text,
  enlace    text,
  nota      text,
  extra     jsonb not null default '{}',
  primary key (viaje_id, item_id, id),
  foreign key (viaje_id, item_id) references public.items (viaje_id, id) on delete cascade
);

create table public.reservas (
  viaje_id       uuid not null,
  item_id        text not null,
  persona        text not null,                  -- nombre, como figura en viajes.viajeros
  orden          integer not null,
  codigo         text,
  apellido       text,
  agencia        text,
  agencia_codigo text,
  agencia_ojo    boolean,
  precio         numeric,
  moneda         text,
  extra          jsonb not null default '{}',
  primary key (viaje_id, item_id, persona),
  foreign key (viaje_id, item_id) references public.items (viaje_id, id) on delete cascade
);

create table public.gastos (
  viaje_id    uuid not null references public.viajes (id) on delete cascade,
  id          text not null,
  orden       integer not null,
  fecha       date,
  descripcion text,
  categoria   text,
  monto       numeric,
  moneda      text,
  forma_pago  text,
  pago_por    text,                              -- nombre, como figura en viajes.viajeros
  extra       jsonb not null default '{}',
  primary key (viaje_id, id)
);
create index on public.gastos (viaje_id, fecha);

create table public.documentos (
  viaje_id   uuid not null references public.viajes (id) on delete cascade,
  id         text not null check (id ~ '^[a-z0-9]{8,40}$'),
  item_id    text not null,
  nombre     text not null check (length(nombre) between 1 and 300),
  tipo       text not null check (tipo ~ '^image/' or tipo = 'application/pdf'),
  tamano     integer not null check (tamano between 0 and 15728640),
  de_quien   text,                               -- si es de una sola persona
  agregado   timestamptz not null default now(),
  subido_por uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (viaje_id, id),
  -- guardar_viaje() vuelve a escribir los ítems: por eso se controla recién al final de la transacción
  foreign key (viaje_id, item_id) references public.items (viaje_id, id) deferrable initially deferred
);
create index on public.documentos (viaje_id, item_id);
comment on table public.documentos is 'El archivo está en Storage, depósito «documentos», con la ruta <viaje_id>/<id>.';

------------------------------------------------------------------------------------------------------------
-- Quién puede ver qué
------------------------------------------------------------------------------------------------------------

-- Estas funciones leen viaje_miembros sin pasar por sus políticas: si no, la política se consultaría a sí misma
create function privado.mis_viajes() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select viaje_id from public.viaje_miembros where persona_id = (select auth.uid())
$$;

create function privado.viajes_propios() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select viaje_id from public.viaje_miembros where persona_id = (select auth.uid()) and rol = 'dueno'
$$;

create function privado.personas_conocidas() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select otra.persona_id
  from public.viaje_miembros yo join public.viaje_miembros otra using (viaje_id)
  where yo.persona_id = (select auth.uid())
$$;

alter table public.perfiles       enable row level security;
alter table public.viajes         enable row level security;
alter table public.viaje_miembros enable row level security;
alter table public.invitaciones   enable row level security;
alter table public.paradas        enable row level security;
alter table public.items          enable row level security;
alter table public.opciones       enable row level security;
alter table public.reservas       enable row level security;
alter table public.gastos         enable row level security;
alter table public.documentos     enable row level security;

create policy "Ver el perfil propio y el de quienes comparten un viaje" on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or id in (select privado.personas_conocidas()));
create policy "Cambiar el nombre propio" on public.perfiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Ver los viajes de los que soy parte" on public.viajes for select to authenticated
  using (id in (select privado.mis_viajes()));
create policy "Crear viajes a mi nombre" on public.viajes for insert to authenticated
  with check (creado_por = (select auth.uid()));
create policy "Cambiar los viajes de los que soy parte" on public.viajes for update to authenticated
  using (id in (select privado.mis_viajes())) with check (id in (select privado.mis_viajes()));

create policy "Ver quiénes comparten mis viajes" on public.viaje_miembros for select to authenticated
  using (viaje_id in (select privado.mis_viajes()));
create policy "Salir de un viaje, o quitar a alguien del propio" on public.viaje_miembros for delete to authenticated
  using (rol <> 'dueno' and (persona_id = (select auth.uid()) or viaje_id in (select privado.viajes_propios())));

create policy "Ver las invitaciones de mis viajes" on public.invitaciones for select to authenticated
  using (viaje_id in (select privado.viajes_propios()));
create policy "Invitar a mis viajes" on public.invitaciones for insert to authenticated
  with check (creada_por = (select auth.uid()) and viaje_id in (select privado.viajes_propios()));
create policy "Anular invitaciones de mis viajes" on public.invitaciones for delete to authenticated
  using (viaje_id in (select privado.viajes_propios()));

create policy "Quienes viajan" on public.paradas for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));
create policy "Quienes viajan" on public.items for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));
create policy "Quienes viajan" on public.opciones for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));
create policy "Quienes viajan" on public.reservas for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));
create policy "Quienes viajan" on public.gastos for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));
create policy "Quienes viajan" on public.documentos for all to authenticated
  using (viaje_id in (select privado.mis_viajes())) with check (viaje_id in (select privado.mis_viajes()));

-- Permisos de cada tabla. Quien no ingresó («anon») no tiene ninguno.
revoke all on public.perfiles, public.viajes, public.viaje_miembros, public.invitaciones, public.paradas, public.items,
  public.opciones, public.reservas, public.gastos, public.documentos from anon, authenticated;
grant select on public.perfiles, public.viajes, public.viaje_miembros, public.invitaciones to authenticated;
grant update (nombre) on public.perfiles to authenticated;
grant insert (id, nombre) on public.viajes to authenticated;
-- «borrado» y «creado_por» no se pueden tocar directamente: borrar es solo de quien creó el viaje (quitar_viaje)
grant update (nombre, desde, hasta, viajeros, presupuesto, presupuesto_durante, moneda, salida, ciudades, notas_ciudad,
  preparacion, ruta, extra, version, version_docs, cambiado, cambiado_por) on public.viajes to authenticated;
grant delete on public.viaje_miembros, public.invitaciones to authenticated;
grant insert (viaje_id, codigo_hash) on public.invitaciones to authenticated;
grant select, insert, update, delete on public.paradas, public.items, public.opciones, public.reservas, public.gastos,
  public.documentos to authenticated;
grant all on public.perfiles, public.viajes, public.viaje_miembros, public.invitaciones, public.paradas, public.items,
  public.opciones, public.reservas, public.gastos, public.documentos to service_role;

------------------------------------------------------------------------------------------------------------
-- Tareas automáticas
------------------------------------------------------------------------------------------------------------

-- Cada cuenta nueva tiene su perfil
create function privado.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, correo, nombre)
  values (new.id, new.email, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), split_part(new.email, '@', 1), ''), 80))
  on conflict (id) do update set correo = excluded.correo;
  return new;
end $$;
create trigger crear_perfil after insert or update of email on auth.users
  for each row execute function privado.crear_perfil();
insert into public.perfiles (id, correo, nombre)
  select id, email, left(coalesce(split_part(email, '@', 1), ''), 80) from auth.users on conflict do nothing;

-- Quien crea un viaje queda como dueño
create function privado.agregar_dueno() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.viaje_miembros (viaje_id, persona_id, rol) values (new.id, new.creado_por, 'dueno');
  return new;
end $$;
create trigger agregar_dueno after insert on public.viajes
  for each row when (new.creado_por is not null) execute function privado.agregar_dueno();

-- Al cambiar los archivos, los demás dispositivos se enteran
create function privado.avisar_documentos() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.viajes set version_docs = version_docs + 1 where id = coalesce(new.viaje_id, old.viaje_id);
  return null;
end $$;
create trigger avisar_documentos after insert or update or delete on public.documentos
  for each row execute function privado.avisar_documentos();

------------------------------------------------------------------------------------------------------------
-- Del formato de la app a las tablas, y al revés
------------------------------------------------------------------------------------------------------------

-- Leen un dato del texto JSON solo si entra exacto en la columna; si no, devuelven null y el dato queda en «extra»
create function privado.texto(j jsonb, k text) returns text language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) = 'string' then j ->> k end
$$;
create function privado.numero(j jsonb, k text) returns numeric language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) = 'number' then (j ->> k)::numeric end
$$;
create function privado.entero(j jsonb, k text) returns integer language sql immutable set search_path = '' as $$
  select case when n = trunc(n) and n between 0 and 1000000 then n::integer end from privado.numero(j, k) n
$$;
create function privado.logico(j jsonb, k text) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) = 'boolean' then (j ->> k)::boolean end
$$;
create function privado.fecha(j jsonb, k text) returns date language plpgsql immutable set search_path = '' as $$
begin
  if privado.texto(j, k) ~ '^[12]\d{3}-\d{2}-\d{2}$' then return (j ->> k)::date; end if;
  return null;
exception when datetime_field_overflow or invalid_datetime_format then return null; -- 30 de febrero, por ejemplo
end $$;
create function privado.hora(j jsonb, k text) returns time language sql immutable set search_path = '' as $$
  select case when privado.texto(j, k) ~ '^([01]\d|2[0-3]):[0-5]\d$' then (j ->> k)::time end
$$;
create function privado.textos(j jsonb, k text) returns text[] language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) = 'array' and not jsonb_path_exists(j -> k, 'strict $[*] ? (@.type() != "string")')
    then array(select jsonb_array_elements_text(j -> k)) end
$$;
-- Un objeto con exactamente estas dos claves, para guardarlo en dos columnas
create function privado.par(j jsonb, k text, a text, b text) returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) = 'object' and (j -> k) - a - b = '{}' and (j -> k) ?& array[a, b] then j -> k end
$$;
create function privado.dato(j jsonb, k text) returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j -> k) in ('object', 'array') then j -> k end
$$;
create function privado.hhmm(t time) returns text language sql immutable set search_path = '' as $$
  select lpad(extract(hour from t)::text, 2, '0') || ':' || lpad(extract(minute from t)::text, 2, '0')
$$;
-- Lo que las columnas no reproducen igual
create function privado.sobrante(original jsonb, columnas jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(original) where columnas -> key is distinct from value
$$;
-- Un objeto sin las claves vacías (solo las de primer nivel: lo de adentro no se toca)
create function privado.sin_nulos(j jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(j) where value <> 'null'
$$;

create function privado.parada_a_json(p public.paradas) returns jsonb language sql immutable set search_path = '' as $$
  select p.extra || privado.sin_nulos(jsonb_build_object('id', p.id, 'ciudad', p.ciudad, 'noches', p.noches, 'medio', p.medio,
    'noct', p.nocturno, 'fijo', p.fija, 'sale', p.sale, 'dur', p.dura))
$$;
create function privado.parada_de_json(viaje uuid, orden bigint, vuelta boolean, j jsonb) returns public.paradas
language plpgsql immutable set search_path = '' as $$
declare p public.paradas;
begin
  p.viaje_id := viaje; p.orden := orden; p.es_vuelta := vuelta; p.extra := '{}';
  p.id := coalesce(privado.texto(j, 'id'), case when vuelta then 'vuelta' else 'parada' || orden end);
  p.ciudad := privado.texto(j, 'ciudad'); p.noches := privado.entero(j, 'noches'); p.medio := privado.texto(j, 'medio');
  p.nocturno := privado.logico(j, 'noct'); p.fija := privado.logico(j, 'fijo');
  p.sale := privado.texto(j, 'sale'); p.dura := privado.numero(j, 'dur');
  p.extra := privado.sobrante(j, privado.parada_a_json(p));
  return p;
end $$;

create function privado.item_a_json(i public.items) returns jsonb language sql immutable set search_path = '' as $$
  select i.extra || privado.sin_nulos(jsonb_build_object('id', i.id, 'clase', i.clase, 'tipo', i.tipo, 'origen', i.origen,
      'destino', i.destino, 'ciudad', i.ciudad, 'nombre', i.nombre, 'direccion', i.direccion, 'fecha', i.fecha, 'fechaFin', i.fecha_fin,
      'hora', privado.hhmm(i.hora), 'horaFin', privado.hhmm(i.hora_fin), 'horaIn', privado.hhmm(i.hora_ingreso),
      'horaOut', privado.hhmm(i.hora_salida), 'estado', i.estado, 'paga', i.paga, 'pagoEl', i.pagado_el, 'forma', i.forma_pago,
      'cobro', case when i.cobro_monto is not null and i.cobro_moneda is not null
        then jsonb_build_object('monto', i.cobro_monto, 'moneda', i.cobro_moneda) end))
    || privado.sin_nulos(jsonb_build_object('porPersona', i.por_persona, 'elegida', i.elegida, 'codigo', i.codigo, 'apellido', i.apellido,
      'agNom', i.agencia, 'agCod', i.agencia_codigo, 'agOjo', i.agencia_ojo, 'notas', i.notas, 'lugarSale', i.lugar_salida,
      'partida', i.partida, 'partidaPos', case when i.partida_lat is not null and i.partida_lon is not null
        then jsonb_build_object('lat', i.partida_lat, 'lon', i.partida_lon) end,
      'checkin', i.checkin, 'checkinHecho', i.checkin_hecho, 'eq', i.equipaje, 'escalas', i.escalas, 'par', i.parada, 'auto', i.automatico))
$$;
create function privado.item_de_json(viaje uuid, orden bigint, j jsonb) returns public.items
language plpgsql immutable set search_path = '' as $$
declare i public.items; c jsonb := privado.par(j, 'cobro', 'monto', 'moneda'); p jsonb := privado.par(j, 'partidaPos', 'lat', 'lon');
begin
  i.viaje_id := viaje; i.orden := orden; i.extra := '{}';
  i.id := coalesce(privado.texto(j, 'id'), 'item' || orden); i.clase := privado.texto(j, 'clase'); i.tipo := privado.texto(j, 'tipo');
  i.origen := privado.texto(j, 'origen'); i.destino := privado.texto(j, 'destino'); i.ciudad := privado.texto(j, 'ciudad');
  i.nombre := privado.texto(j, 'nombre'); i.direccion := privado.texto(j, 'direccion');
  i.fecha := privado.fecha(j, 'fecha'); i.fecha_fin := privado.fecha(j, 'fechaFin');
  i.hora := privado.hora(j, 'hora'); i.hora_fin := privado.hora(j, 'horaFin');
  i.hora_ingreso := privado.hora(j, 'horaIn'); i.hora_salida := privado.hora(j, 'horaOut');
  i.estado := privado.texto(j, 'estado'); i.paga := privado.texto(j, 'paga'); i.pagado_el := privado.fecha(j, 'pagoEl');
  i.forma_pago := privado.texto(j, 'forma');
  if privado.numero(c, 'monto') is not null and privado.texto(c, 'moneda') is not null then
    i.cobro_monto := privado.numero(c, 'monto'); i.cobro_moneda := privado.texto(c, 'moneda');
  end if;
  i.por_persona := privado.logico(j, 'porPersona'); i.elegida := privado.texto(j, 'elegida');
  i.codigo := privado.texto(j, 'codigo'); i.apellido := privado.texto(j, 'apellido'); i.agencia := privado.texto(j, 'agNom');
  i.agencia_codigo := privado.texto(j, 'agCod'); i.agencia_ojo := privado.logico(j, 'agOjo'); i.notas := privado.texto(j, 'notas');
  i.lugar_salida := privado.texto(j, 'lugarSale'); i.partida := privado.texto(j, 'partida');
  if privado.numero(p, 'lat') is not null and privado.numero(p, 'lon') is not null then
    i.partida_lat := privado.numero(p, 'lat'); i.partida_lon := privado.numero(p, 'lon');
  end if;
  i.checkin := privado.texto(j, 'checkin'); i.checkin_hecho := privado.logico(j, 'checkinHecho');
  i.equipaje := privado.dato(j, 'eq'); i.escalas := privado.dato(j, 'escalas');
  i.parada := privado.texto(j, 'par'); i.automatico := privado.logico(j, 'auto');
  -- Las opciones y las reservas van a sus tablas
  if jsonb_typeof(j -> 'opciones') = 'array' then j := j - 'opciones'; end if;
  if jsonb_typeof(j -> 'sep') = 'array' and j -> 'sep' <> '[]' then j := j - 'sep'; end if;
  i.extra := privado.sobrante(j, privado.item_a_json(i));
  return i;
end $$;

create function privado.opcion_a_json(o public.opciones) returns jsonb language sql immutable set search_path = '' as $$
  select o.extra || privado.sin_nulos(jsonb_build_object('id', o.id, 'proveedor', o.proveedor, 'precio', o.precio, 'moneda', o.moneda,
    'link', o.enlace, 'nota', o.nota))
$$;
create function privado.opcion_de_json(viaje uuid, item text, orden bigint, j jsonb) returns public.opciones
language plpgsql immutable set search_path = '' as $$
declare o public.opciones;
begin
  o.viaje_id := viaje; o.item_id := item; o.orden := orden; o.extra := '{}';
  o.id := coalesce(privado.texto(j, 'id'), 'opcion' || orden); o.proveedor := privado.texto(j, 'proveedor');
  o.precio := privado.numero(j, 'precio'); o.moneda := privado.texto(j, 'moneda');
  o.enlace := privado.texto(j, 'link'); o.nota := privado.texto(j, 'nota');
  o.extra := privado.sobrante(j, privado.opcion_a_json(o));
  return o;
end $$;

create function privado.reserva_a_json(r public.reservas) returns jsonb language sql immutable set search_path = '' as $$
  select r.extra || privado.sin_nulos(jsonb_build_object('id', r.persona, 'codigo', r.codigo, 'apellido', r.apellido, 'agNom', r.agencia,
    'agCod', r.agencia_codigo, 'agOjo', r.agencia_ojo, 'precio', r.precio, 'moneda', r.moneda))
$$;
create function privado.reserva_de_json(viaje uuid, item text, orden bigint, j jsonb) returns public.reservas
language plpgsql immutable set search_path = '' as $$
declare r public.reservas;
begin
  r.viaje_id := viaje; r.item_id := item; r.orden := orden; r.extra := '{}';
  r.persona := coalesce(privado.texto(j, 'id'), 'persona' || orden); r.codigo := privado.texto(j, 'codigo');
  r.apellido := privado.texto(j, 'apellido'); r.agencia := privado.texto(j, 'agNom'); r.agencia_codigo := privado.texto(j, 'agCod');
  r.agencia_ojo := privado.logico(j, 'agOjo'); r.precio := privado.numero(j, 'precio'); r.moneda := privado.texto(j, 'moneda');
  r.extra := privado.sobrante(j, privado.reserva_a_json(r));
  return r;
end $$;

create function privado.gasto_a_json(g public.gastos) returns jsonb language sql immutable set search_path = '' as $$
  select g.extra || privado.sin_nulos(jsonb_build_object('id', g.id, 'desc', g.descripcion, 'monto', g.monto, 'moneda', g.moneda,
    'forma', g.forma_pago, 'cat', g.categoria, 'fecha', g.fecha, 'pagoPor', g.pago_por))
$$;
create function privado.gasto_de_json(viaje uuid, orden bigint, j jsonb) returns public.gastos
language plpgsql immutable set search_path = '' as $$
declare g public.gastos;
begin
  g.viaje_id := viaje; g.orden := orden; g.extra := '{}';
  g.id := coalesce(privado.texto(j, 'id'), 'gasto' || orden); g.descripcion := privado.texto(j, 'desc');
  g.monto := privado.numero(j, 'monto'); g.moneda := privado.texto(j, 'moneda'); g.forma_pago := privado.texto(j, 'forma');
  g.categoria := privado.texto(j, 'cat'); g.fecha := privado.fecha(j, 'fecha'); g.pago_por := privado.texto(j, 'pagoPor');
  g.extra := privado.sobrante(j, privado.gasto_a_json(g));
  return g;
end $$;

-- Datos generales del viaje, sin las listas
create function privado.viaje_a_json(v public.viajes) returns jsonb language sql immutable set search_path = '' as $$
  select v.extra || privado.sin_nulos(jsonb_build_object('id', v.id, 'nombre', v.nombre, 'desde', v.desde, 'hasta', v.hasta,
    'viajeros', to_jsonb(v.viajeros), 'presupuesto', v.presupuesto, 'presViaje', v.presupuesto_durante, 'moneda', v.moneda,
    'ciudades', to_jsonb(v.ciudades), 'notasCiudad', v.notas_ciudad, 'prep', v.preparacion))
$$;

------------------------------------------------------------------------------------------------------------
-- Funciones que usa la app
------------------------------------------------------------------------------------------------------------

-- Los viajes de quien pregunta, con su versión: sirve para saber qué hay que traer
create function public.listar_viajes()
returns table (id uuid, version integer, docs integer, rol text, borrado boolean)
language sql stable security invoker set search_path = '' as $$
  select v.id, v.version, v.version_docs, m.rol, v.borrado is not null
  from public.viaje_miembros m join public.viajes v on v.id = m.viaje_id
  where m.persona_id = (select auth.uid())
$$;

-- El viaje completo en el formato de la app; null si no existe o no se tiene acceso
create function public.leer_viaje(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('version', v.version, 'viaje',
    privado.viaje_a_json(v)
    || jsonb_build_object(
      'items', coalesce((
        select jsonb_agg(privado.item_a_json(i)
          || jsonb_build_object('opciones', coalesce((
            select jsonb_agg(privado.opcion_a_json(o) order by o.orden) from public.opciones o
            where o.viaje_id = i.viaje_id and o.item_id = i.id), '[]'))
          || coalesce((
            select jsonb_build_object('sep', jsonb_agg(privado.reserva_a_json(r) order by r.orden)) from public.reservas r
            where r.viaje_id = i.viaje_id and r.item_id = i.id having count(*) > 0), '{}')
          order by i.orden)
        from public.items i where i.viaje_id = v.id), '[]'),
      'gastos', coalesce((
        select jsonb_agg(privado.gasto_a_json(g) order by g.orden) from public.gastos g where g.viaje_id = v.id), '[]'))
    || case when v.ruta is null then '{}' else jsonb_build_object('ruta',
      v.ruta || privado.sin_nulos(jsonb_build_object('salida', v.salida))
      || jsonb_build_object('paradas', coalesce((
        select jsonb_agg(privado.parada_a_json(p) order by p.orden) from public.paradas p
        where p.viaje_id = v.id and not p.es_vuelta), '[]'))
      || coalesce((
        select jsonb_build_object('vuelta', privado.parada_a_json(p)) from public.paradas p
        where p.viaje_id = v.id and p.es_vuelta), '{}')) end)
  from public.viajes v where v.id = p_id and v.borrado is null
$$;

-- Pone o saca un viaje de la papelera. Solo quien lo creó.
create function privado.marcar_borrado(p_id uuid, p_borrar boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_id not in (select privado.viajes_propios()) then
    raise exception 'Solo quien creó el viaje lo puede borrar o recuperar' using errcode = '42501';
  end if;
  update public.viajes set borrado = case when p_borrar then now() end, version = version + 1,
    cambiado = now(), cambiado_por = (select auth.uid()) where id = p_id;
end $$;

-- Guarda el viaje entero. p_version es la última que vio el dispositivo (0 = viaje nuevo).
-- Devuelve {"guardado": true, "version": n}, o {"guardado": false, "version": n} si otra persona guardó antes.
create function public.guardar_viaje(p_id uuid, p_version integer, p_viaje jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  actual integer; papelera boolean; nueva integer; ruta jsonb := p_viaje -> 'ruta'; resto jsonb; v public.viajes;
begin
  if jsonb_typeof(p_viaje) is distinct from 'object' or jsonb_typeof(p_viaje -> 'items') is distinct from 'array'
    or jsonb_typeof(p_viaje -> 'gastos') is distinct from 'array' then
    raise exception 'El viaje está incompleto' using errcode = '22023';
  end if;
  if pg_column_size(p_viaje) > 3000000 then
    raise exception 'El viaje es demasiado grande' using errcode = '22023';
  end if;

  select x.version, x.borrado is not null into actual, papelera from public.viajes x where x.id = p_id for update;
  if not found then
    if p_version <> 0 then raise exception 'El viaje no existe o ya no tenés acceso' using errcode = 'P0002'; end if;
    begin
      insert into public.viajes (id, nombre) values (p_id, privado.texto(p_viaje, 'nombre'));
    exception when unique_violation then -- lo creó otro dispositivo en este mismo momento, o es de otra persona
      select x.version into actual from public.viajes x where x.id = p_id;
      if not found then raise exception 'El viaje no existe o ya no tenés acceso' using errcode = 'P0002'; end if;
      return jsonb_build_object('guardado', false, 'version', actual);
    end;
    nueva := 1;
  elsif papelera then
    if p_version <> 0 then raise exception 'El viaje fue borrado' using errcode = 'P0002'; end if;
    perform privado.marcar_borrado(p_id, false); -- volvieron a importar un viaje que habían borrado: se recupera
    nueva := actual + 1;
  elsif p_version <> actual then
    return jsonb_build_object('guardado', false, 'version', actual);
  else
    nueva := actual + 1;
  end if;

  -- Datos generales
  v.id := p_id; v.extra := '{}'; v.nombre := privado.texto(p_viaje, 'nombre');
  v.desde := privado.fecha(p_viaje, 'desde'); v.hasta := privado.fecha(p_viaje, 'hasta');
  v.viajeros := coalesce(privado.textos(p_viaje, 'viajeros'), '{}'); v.ciudades := coalesce(privado.textos(p_viaje, 'ciudades'), '{}');
  v.presupuesto := privado.numero(p_viaje, 'presupuesto'); v.presupuesto_durante := privado.numero(p_viaje, 'presViaje');
  v.moneda := privado.texto(p_viaje, 'moneda');
  v.notas_ciudad := case when jsonb_typeof(p_viaje -> 'notasCiudad') = 'object' then p_viaje -> 'notasCiudad' else '{}' end;
  v.preparacion := privado.dato(p_viaje, 'prep');
  resto := p_viaje - 'items' - 'gastos';
  if jsonb_typeof(ruta) = 'object' and jsonb_typeof(ruta -> 'paradas') = 'array' then
    resto := resto - 'ruta'; v.salida := privado.texto(ruta, 'salida');
    v.ruta := ruta - 'paradas';
    if v.salida is not null then v.ruta := v.ruta - 'salida'; end if;
    if jsonb_typeof(ruta -> 'vuelta') = 'object' then v.ruta := v.ruta - 'vuelta'; end if;
  else
    ruta := null;
  end if;
  v.extra := privado.sobrante(resto, privado.viaje_a_json(v)) - 'viajeros' - 'ciudades' - 'notasCiudad' - 'id';
  update public.viajes x set nombre = v.nombre, desde = v.desde, hasta = v.hasta, viajeros = v.viajeros, presupuesto = v.presupuesto,
    presupuesto_durante = v.presupuesto_durante, moneda = v.moneda, salida = v.salida, ciudades = v.ciudades,
    notas_ciudad = v.notas_ciudad, preparacion = v.preparacion, ruta = v.ruta, extra = v.extra, version = nueva,
    cambiado = now(), cambiado_por = (select auth.uid())
  where x.id = p_id;

  -- Recorrido
  delete from public.paradas where viaje_id = p_id;
  if ruta is not null then
    insert into public.paradas select p.* from jsonb_array_elements(ruta -> 'paradas') with ordinality x (j, n),
      lateral privado.parada_de_json(p_id, x.n, false, x.j) p;
    if jsonb_typeof(ruta -> 'vuelta') = 'object' then
      insert into public.paradas select p.* from privado.parada_de_json(p_id, 100000, true, ruta -> 'vuelta') p;
    end if;
  end if;

  -- Tramos, hospedajes y actividades, con sus precios y reservas
  delete from public.items where viaje_id = p_id;
  insert into public.items select i.* from jsonb_array_elements(p_viaje -> 'items') with ordinality x (j, n),
    lateral privado.item_de_json(p_id, x.n, x.j) i;
  insert into public.opciones select o.* from jsonb_array_elements(p_viaje -> 'items') with ordinality x (j, n),
    lateral jsonb_array_elements(case when jsonb_typeof(x.j -> 'opciones') = 'array' then x.j -> 'opciones' else '[]' end)
      with ordinality y (j, n),
    lateral privado.opcion_de_json(p_id, coalesce(privado.texto(x.j, 'id'), 'item' || x.n), y.n, y.j) o;
  insert into public.reservas select r.* from jsonb_array_elements(p_viaje -> 'items') with ordinality x (j, n),
    lateral jsonb_array_elements(case when jsonb_typeof(x.j -> 'sep') = 'array' then x.j -> 'sep' else '[]' end)
      with ordinality y (j, n),
    lateral privado.reserva_de_json(p_id, coalesce(privado.texto(x.j, 'id'), 'item' || x.n), y.n, y.j) r;
  delete from public.documentos d where d.viaje_id = p_id
    and not exists (select from public.items i where i.viaje_id = p_id and i.id = d.item_id);

  -- Gastos
  delete from public.gastos where viaje_id = p_id;
  insert into public.gastos select g.* from jsonb_array_elements(p_viaje -> 'gastos') with ordinality x (j, n),
    lateral privado.gasto_de_json(p_id, x.n, x.j) g;

  return jsonb_build_object('guardado', true, 'version', nueva);
end $$;

-- Borra el viaje (si es propio, va a la papelera) o deja de verlo (si es de otra persona)
create function public.quitar_viaje(p_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_id in (select privado.viajes_propios()) then
    perform privado.marcar_borrado(p_id, true);
  else
    delete from public.viaje_miembros where viaje_id = p_id and persona_id = (select auth.uid());
  end if;
end $$;

create function public.listar_documentos(p_viaje uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('version', v.version_docs, 'documentos', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'item_id', d.item_id, 'nombre', d.nombre, 'tipo', d.tipo, 'tamano', d.tamano,
      'de_quien', d.de_quien, 'agregado', floor(extract(epoch from d.agregado) * 1000)) order by d.agregado)
    from public.documentos d where d.viaje_id = v.id), '[]'))
  from public.viajes v where v.id = p_viaje and v.borrado is null
$$;

-- Crea un enlace de un solo uso. El código se devuelve una única vez: en la base queda solo su huella.
create function public.crear_invitacion(p_viaje uuid) returns text
language plpgsql volatile security invoker set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.invitaciones where viaje_id = p_viaje and vence < now();
  if (select count(*) from public.invitaciones where viaje_id = p_viaje and usada is null) >= 20 then
    raise exception 'Hay demasiadas invitaciones sin usar' using errcode = '22023';
  end if;
  insert into public.invitaciones (viaje_id, codigo_hash) values (p_viaje, sha256(convert_to(codigo, 'UTF8')));
  return codigo;
end $$;

create function privado.aceptar_invitacion(p_codigo text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare yo uuid := (select auth.uid()); inv public.invitaciones;
begin
  if yo is null then raise exception 'Hay que ingresar' using errcode = '42501'; end if;
  select i.* into inv from public.invitaciones i join public.viajes v on v.id = i.viaje_id and v.borrado is null
    where i.codigo_hash = sha256(convert_to(p_codigo, 'UTF8')) for update of i;
  if not found then return null; end if;
  if exists (select from public.viaje_miembros where viaje_id = inv.viaje_id and persona_id = yo) then
    return inv.viaje_id; -- ya era parte del viaje: no se gasta la invitación
  end if;
  if inv.usada is not null or inv.vence < now() then return null; end if;
  insert into public.viaje_miembros (viaje_id, persona_id, rol) values (inv.viaje_id, yo, 'editor');
  update public.invitaciones set usada = now(), usada_por = yo where id = inv.id;
  return inv.viaje_id;
end $$;

-- Devuelve el viaje al que se sumó, o null si el enlace no sirve
create function public.aceptar_invitacion(p_codigo text) returns uuid
language sql volatile security invoker set search_path = '' as $$ select privado.aceptar_invitacion(p_codigo) $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.listar_viajes(), public.leer_viaje(uuid), public.guardar_viaje(uuid, integer, jsonb),
  public.quitar_viaje(uuid), public.listar_documentos(uuid), public.crear_invitacion(uuid), public.aceptar_invitacion(text) to authenticated;
revoke execute on all functions in schema privado from public, anon;
grant execute on all functions in schema privado to authenticated, service_role;
revoke execute on function privado.crear_perfil(), privado.agregar_dueno() from authenticated;

------------------------------------------------------------------------------------------------------------
-- Archivos adjuntos (Storage) y avisos en vivo (Realtime)
------------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 15728640, array['image/*', 'application/pdf']);

-- La primera carpeta de la ruta es el viaje: <viaje_id>/<documento>
create policy "Ver los archivos de mis viajes" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] in (select v::text from privado.mis_viajes() v));
create policy "Subir archivos a mis viajes" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] in (select v::text from privado.mis_viajes() v));
create policy "Reemplazar archivos de mis viajes" on storage.objects for update to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] in (select v::text from privado.mis_viajes() v))
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] in (select v::text from privado.mis_viajes() v));
create policy "Borrar archivos de mis viajes" on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] in (select v::text from privado.mis_viajes() v));

-- Cuando cambia un viaje, los otros dispositivos que lo tienen abierto se enteran al momento
alter publication supabase_realtime add table public.viajes;

commit;

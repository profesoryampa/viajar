# Viajar gasolero

Planificador de viajes: recorrido, pasajes, hospedajes, gastos, clima y transporte. Next.js + Supabase.

La versión anterior (HTML sin servidor, en la carpeta de arriba) sigue publicada en GitHub Pages y no depende de esta. La app para Android está en [`../app`](../app) y usa la misma base de datos.

## Puesta en marcha

Si ya hay un Supabase funcionando con este esquema, propio o en supabase.com, ir directo al paso 2.

### 1. Crear el proyecto en Supabase

1. Entrar en [supabase.com](https://supabase.com), **New project**. Elegir la región más cercana (São Paulo) y guardar la contraseña de la base en un lugar seguro: la app no la usa.
2. **SQL Editor → New query**: pegar todo el contenido de [`supabase/migrations/20261225000000_esquema_inicial.sql`](supabase/migrations/20261225000000_esquema_inicial.sql) y tocar **Run**. Crea las tablas, los permisos, las funciones y el depósito de archivos. Se ejecuta una sola vez; si da error no queda nada a medias. Después, hacer lo mismo con [`20261226000000_asistente.sql`](supabase/migrations/20261226000000_asistente.sql), que pone el tope diario de la IA.
3. **Authentication → Users → Add user → Create new user**: crear una cuenta por persona, con **Auto Confirm User** marcado. Cada una puede cambiar después su contraseña en «Mi cuenta».
4. **Authentication → Sign In / Providers**: desactivar **Allow new users to sign up**. Sin esto, cualquiera podría crearse una cuenta (no vería los viajes de otros, pero usaría el espacio del proyecto).

### 2. Publicar en Vercel

1. En [vercel.com](https://vercel.com), **Add New → Project** e importar el repositorio `viajar`.
2. En **Root Directory** elegir `web`. El resto lo detecta solo.
3. En **Environment Variables** cargar los dos valores de Supabase (**Project Settings → API Keys**):

   | Nombre | Valor |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | la dirección del proyecto, `https://….supabase.co`, o la del servidor propio |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | la clave que empieza con `sb_publishable_` |

   Son los mismos dos que están en `.env.local` en la computadora donde se desarrolla; ese archivo no se sube al repositorio. Los dos son públicos. La clave secreta (`sb_secret_…` o `service_role`) **no se usa**: no hay que cargarla en Vercel ni compartirla.
4. **Deploy**. Si más adelante cambian esas variables, hay que volver a publicar.

### 3. Pasar el viaje

1. En la versión anterior: **Más → Exportar copia**.
2. En la nueva, **una sola persona** ingresa y toca **Importar copia**.
3. Esa persona entra al viaje, **Más → Viajar juntos → Crear enlace de invitación**, y se lo manda a la otra.

Los archivos adjuntos no van en la copia: hay que volver a subirlos. Esta vez los ven los dos.

## Asistente de recorridos en Santiago

En **Ciudades → Santiago → Cómo llegar**, la app calcula el viaje en metro y bus con los [datos oficiales de la DTPM](https://www.dtpm.cl/index.php/noticias/gtfs-vigente): línea, cartel, dónde bajar, precio, vuelta y hasta qué hora. El cálculo se hace en el dispositivo y no necesita clave ni, una vez abierto, internet.

El botón **Explicar con IA** le pide a Claude que cuente esos mismos pasos con más detalle. La IA no elige el recorrido: si en la respuesta aparece una línea, parada u hora que no está en el cálculo, se descarta. Para activarlo:

1. En Supabase, **SQL Editor**: ejecutar [`20261226000000_asistente.sql`](supabase/migrations/20261226000000_asistente.sql). Limita a 15 explicaciones por persona y por día.
2. Crear una clave en [platform.claude.com](https://platform.claude.com) → **API Keys**.
3. En Vercel, **Settings → Environment Variables**: agregarla como `ANTHROPIC_API_KEY`, marcada como **Sensitive**, y volver a publicar. En la computadora va en `.env.local`.

La clave es secreta: no lleva `NEXT_PUBLIC_`, no se sube al repositorio ni se comparte. A Anthropic se le envían los nombres de los dos lugares, el recorrido y la cantidad de personas; lo guarda 30 días.

**Actualizar los recorridos.** Los datos valen hasta el 31 de enero de 2027; después la app vuelve al cálculo solo con metro. Para renovarlos, bajar el GTFS vigente, descomprimirlo y correr `node herramientas/santiago.mjs <carpeta>`; después, poner el nombre del archivo nuevo en `ARCHIVO` (`lib/viajar/micros.js`) y borrar el anterior.

## Usarla en la computadora

```bash
cp .env.example .env.local   # y completar los dos valores
npm install
npm run dev                  # http://localhost:3000
```

| Comando | Qué hace |
| --- | --- |
| `npm test` | Prueba el esquema y los permisos en una base en memoria, sin tocar Supabase, y los cálculos de recorridos |
| `npm run build` | Compila y controla los tipos |
| `npm run formato` | Ordena el código |

## Cómo está hecha

| Carpeta | Contenido |
| --- | --- |
| `app/` | Páginas (`/`, `/ingresar`, `/cuenta`, `/unirse/…`) y la API (`app/api`) |
| `components/` | Componentes de React |
| `lib/viajar/` | Pantallas y lógica de la app, un módulo por tema. `nube.js` sincroniza y `arranque.js` es la entrada |
| `lib/supabase/`, `lib/api.ts`, `proxy.ts` | Conexión con Supabase y control de la sesión |
| `supabase/` | Migraciones SQL y sus pruebas |
| `herramientas/`, `public/datos/` | Recorridos oficiales de Santiago y el programa que los prepara |
| `public/sw.js` | Uso sin internet |

- **Los datos.** Cada dispositivo trabaja sobre su copia y la sincroniza: por eso funciona sin internet. El viaje tiene un número de versión; si otra persona guardó antes, la API responde 409, la app trae esos cambios, los combina y vuelve a guardar.
- **Los permisos** los controla la base de datos (RLS), no solo la app: cada persona accede únicamente a los viajes de los que es parte. Solo quien creó un viaje puede invitar, quitar personas o borrarlo.
- **Un dato nuevo** en un viaje, tramo o gasto no necesita cambiar la base: se guarda en la columna `extra`. Para consultarlo por SQL conviene darle su columna en una migración nueva, y agregarlo a las funciones `…_a_json` y `…_de_json`.

## Mantenimiento

- **Copias.** El plan gratuito de Supabase no hace copias de seguridad. Conviene usar **Exportar copia** cada tanto, y siempre antes de salir de viaje.
- **Pausa.** El plan gratuito pausa el proyecto si pasa cerca de una semana sin uso. Se reactiva desde el panel de Supabase; los datos no se pierden.
- **Recuperar un viaje borrado.** Quien lo creó puede volver a importar una copia. También desde el SQL Editor:

  ```sql
  select id, nombre, borrado from viajes where borrado is not null;
  update viajes set borrado = null, version = version + 1 where id = '…';
  ```

- **Borrar definitivamente** lo que está en la papelera (no se puede deshacer): `delete from viajes where borrado < now() - interval '30 days';`. Los archivos adjuntos se borran aparte, en **Storage → documentos**.

'use client';

import { useEffect } from 'react';
import { recordarUsuario, usuarioGuardado } from '@/lib/dispositivo';
import { configurado } from '@/lib/supabase/config';
import { navegador } from '@/lib/supabase/navegador';
import { crearPuente } from '@/lib/supabase/puente';
import { sesion } from '@/lib/viajar/sesion';

async function abrir() {
  if (!configurado) throw new Error('Falta configurar Supabase: ver web/README.md');
  // Si ya ingresó en este dispositivo se abre directo, aunque no haya internet. La API vuelve a controlar la sesión.
  let usuario = usuarioGuardado();
  if (!usuario) {
    const { data } = await navegador().auth.getSession();
    if (!data.session) return location.replace('/ingresar');
    usuario = { id: data.session.user.id, correo: data.session.user.email ?? '' };
    recordarUsuario(usuario);
  }
  sesion.usuario = usuario;
  sesion.puente = crearPuente();
  const { arrancar } = await import('@/lib/viajar/arranque');
  arrancar();
  if (process.env.NODE_ENV === 'production') void prepararSinInternet();
}

/** Le pasa al service worker la lista de archivos que usó esta versión, para poder abrirla sin conexión. */
async function prepararSinInternet() {
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const { active } = await navigator.serviceWorker.ready;
  const enPagina = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[href]')];
  const usados = [...performance.getEntriesByType('resource').map((r) => r.name), ...enPagina.map((e) => ('src' in e ? e.src : e.href))];
  active?.postMessage({ tipo: 'listo', archivos: [...new Set(usados)].filter((u) => u.startsWith(location.origin + '/_next/static/')) });
}

// La estructura fija de la página. El contenido lo dibujan los módulos de lib/viajar:
// este componente no tiene estado, así que React no vuelve a tocar estos elementos.
export default function Aplicacion() {
  useEffect(() => {
    abrir().catch((e) => {
      console.error(e);
      const app = document.getElementById('app');
      if (app)
        app.innerHTML = `<div class="card empty"><p>No pude abrir la app.</p><p class="small mute"></p><button onclick="location.reload()">Probar de nuevo</button></div>`;
      const detalle = app?.querySelector('.empty .small');
      if (detalle) detalle.textContent = configurado ? 'Revisá la conexión.' : e.message;
    });
  }, []);
  return (
    <>
      <header>
        <div className="brand" data-a="home">
          🧉 Viajar gasolero
        </div>
        <a id="nubeAviso" className="btn small" href="/cuenta" hidden />
        <div className="row" id="nav" />
      </header>
      <main id="app">
        <p className="mute">Abriendo…</p>
      </main>
      <button id="mas" className="primary" data-a="gastoRapido">
        + Gasto
      </button>
      <nav id="abajo" aria-label="Secciones del viaje" />
      <div id="globo" className="small" role="status" hidden />
      <dialog id="dlg" />
      <input type="file" id="docFile" data-c="doc" accept="image/*,application/pdf" multiple hidden />
      <input type="file" id="file" accept=".json,application/json" hidden />
    </>
  );
}

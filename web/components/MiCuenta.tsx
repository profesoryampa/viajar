'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { hayCambiosSinEnviar, limpiarDispositivo, usuarioGuardado, type Usuario } from '@/lib/dispositivo';
import { navegador } from '@/lib/supabase/navegador';
import { confirmar } from '@/lib/viajar/dialogos';

export default function MiCuenta() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [nombre, setNombre] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    const u = usuarioGuardado();
    if (!u) return location.replace('/ingresar?volver=/cuenta');
    setUsuario(u);
    fetch('/api/perfil', { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 401) return location.replace('/ingresar?volver=/cuenta');
        if (!r.ok) throw new Error();
        setNombre((await r.json()).nombre);
      })
      .catch(() => setAviso('Sin conexión: para cambiar la cuenta hace falta internet.'));
  }, []);

  async function guardarNombre(e: FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/perfil', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nombre }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setAviso(r?.ok ? '✓ Nombre guardado.' : (j?.error ?? 'No pude guardarlo. Revisá la conexión.'));
  }

  async function cambiarClave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { error } = await navegador().auth.updateUser({ password: String(new FormData(form).get('nueva')) });
    if (!error) form.reset();
    setAviso(
      !error
        ? '✓ Contraseña cambiada.'
        : error.code === 'same_password'
          ? 'Es la misma contraseña que ya tenías.'
          : error.code === 'weak_password'
            ? 'Es fácil de adivinar: probá con una más larga.'
            : error.code === 'reauthentication_needed'
              ? 'Pasó mucho tiempo desde que ingresaste: cerrá la sesión, volvé a ingresar y probá de nuevo.'
              : 'No pude cambiarla. Revisá la conexión.',
    );
  }

  async function salir() {
    if (!usuario) return;
    const falta = await hayCambiosSinEnviar(usuario.id);
    if (
      falta &&
      !(await confirmar({
        titulo: '¿Cerrar la sesión sin guardar?',
        texto: 'Hay cambios que todavía no se guardaron en la nube. Si cerrás la sesión ahora, se pierden.',
        aceptar: 'Cerrar sesión',
        cancelar: 'Seguir acá',
        peligro: true,
      }))
    )
      return;
    const { error } = await navegador().auth.signOut({ scope: 'local' });
    if (error) return setAviso('No pude cerrar la sesión: hace falta conexión.');
    await limpiarDispositivo(usuario.id);
    location.assign('/ingresar');
  }

  if (!usuario) return <p className="mute">Abriendo…</p>;
  return (
    <>
      <p className="mute">{usuario.correo}</p>
      <p role="status">{aviso}</p>
      <form className="card" onSubmit={guardarNombre}>
        <label htmlFor="nombre">Tu nombre, como lo ven los demás</label>
        <input id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} required />
        <button className="primary">Guardar nombre</button>
      </form>
      <form className="card" onSubmit={cambiarClave}>
        <input type="text" autoComplete="username" value={usuario.correo} readOnly hidden />
        <label htmlFor="nueva">Contraseña nueva</label>
        <input id="nueva" name="nueva" type="password" autoComplete="new-password" minLength={10} required />
        <button>Cambiar contraseña</button>
      </form>
      <div className="card">
        <p>Al cerrar la sesión se borran los viajes de este dispositivo. En la nube no se pierde nada.</p>
        <button className="danger" onClick={salir}>
          Cerrar sesión
        </button>
      </div>
      <p>
        <a href="/">← Volver a los viajes</a>
      </p>
    </>
  );
}

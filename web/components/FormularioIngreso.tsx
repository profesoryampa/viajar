'use client';

import { useState, type FormEvent } from 'react';
import { recordarUsuario } from '@/lib/dispositivo';
import { configurado } from '@/lib/supabase/config';
import { navegador } from '@/lib/supabase/navegador';

/** Después de ingresar solo se vuelve a una página de esta misma app. */
function destino() {
  const v = new URLSearchParams(location.search).get('volver') ?? '/';
  const u = new URL(v, location.origin);
  return u.origin === location.origin ? u.pathname : '/';
}

export default function FormularioIngreso() {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function ingresar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!configurado) return setError('Falta configurar Supabase: ver web/README.md');
    setOcupado(true);
    setError('');
    const { data, error } = await navegador().auth.signInWithPassword({
      email: String(f.get('correo')).trim(),
      password: String(f.get('clave')),
    });
    if (error) {
      setOcupado(false);
      return setError(
        error.code === 'invalid_credentials'
          ? 'El correo o la contraseña no coinciden.'
          : error.code === 'email_not_confirmed'
            ? 'La cuenta todavía no está confirmada.'
            : error.code === 'over_request_rate_limit'
              ? 'Fueron muchos intentos seguidos: esperá unos minutos.'
              : 'No pude ingresar. Revisá la conexión y probá de nuevo.',
      );
    }
    recordarUsuario({ id: data.user.id, correo: data.user.email ?? '' });
    location.assign(destino());
  }

  return (
    <form className="card" onSubmit={ingresar}>
      <label htmlFor="correo">Correo</label>
      <input id="correo" name="correo" type="email" autoComplete="username" required />
      <label htmlFor="clave">Contraseña</label>
      <input id="clave" name="clave" type="password" autoComplete="current-password" required />
      <p role="alert" className="neg">
        {error}
      </p>
      <button className="primary" disabled={ocupado}>
        {ocupado ? 'Ingresando…' : 'Ingresar'}
      </button>
    </form>
  );
}

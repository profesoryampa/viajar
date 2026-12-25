'use client';

import { useState } from 'react';

export default function Unirse({ codigo }: { codigo: string }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function unirme() {
    setOcupado(true);
    setError('');
    const r = await fetch('/api/invitaciones', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codigo }),
    }).catch(() => null);
    if (r?.status === 401) return location.assign('/ingresar?volver=' + encodeURIComponent(location.pathname));
    if (r?.ok) return location.assign('/');
    setOcupado(false);
    setError((await r?.json().catch(() => null))?.error ?? 'No pude abrir la invitación. Revisá la conexión.');
  }

  return (
    <div className="card">
      <p>Vas a ver los mismos tramos, hospedajes, gastos y archivos que quien te invitó, y vas a poder cambiarlos.</p>
      <p role="alert" className="neg">
        {error}
      </p>
      <button className="primary" onClick={unirme} disabled={ocupado}>
        {ocupado ? 'Abriendo…' : 'Unirme al viaje'}
      </button>
    </div>
  );
}

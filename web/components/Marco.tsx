import type { ReactNode } from 'react';

/** Encabezado y ancho de las páginas de cuenta. */
export default function Marco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <>
      <header>
        <div className="brand">🧉 Viajar gasolero</div>
      </header>
      <main className="cuenta">
        <h1>{titulo}</h1>
        {children}
      </main>
    </>
  );
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import 'leaflet/dist/leaflet.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Viajar gasolero',
  description: 'Planificador de viajes: tramos, hospedajes, gastos, conversor, clima y transporte.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-180.png' },
  appleWebApp: { capable: true, title: 'Viajar' },
  formatDetection: { telephone: false },
  robots: { index: false }, // es una app privada: no tiene sentido que aparezca en buscadores
};
export const viewport: Viewport = { themeColor: '#0f766e', viewportFit: 'cover' };

export default function Estructura({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}

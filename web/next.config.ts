import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // La ruta del asistente lee los recorridos desde el disco: hay que llevar el archivo con ella
  outputFileTracingIncludes: { '/api/asistente': ['./public/datos/*.json'] },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
    { source: '/unirse/:codigo', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
  ],
};

export default nextConfig;

import Marco from '@/components/Marco';
import MiCuenta from '@/components/MiCuenta';

export const metadata = { title: 'Mi cuenta · Viajar gasolero' };

export default function Cuenta() {
  return (
    <Marco titulo="Mi cuenta">
      <MiCuenta />
    </Marco>
  );
}

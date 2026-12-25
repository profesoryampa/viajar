import FormularioIngreso from '@/components/FormularioIngreso';
import Marco from '@/components/Marco';

export const metadata = { title: 'Ingresar · Viajar gasolero' };

export default function Ingresar() {
  return (
    <Marco titulo="Ingresar">
      <FormularioIngreso />
    </Marco>
  );
}

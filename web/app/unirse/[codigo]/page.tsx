import Marco from '@/components/Marco';
import Unirse from '@/components/Unirse';

export const metadata = { title: 'Invitación · Viajar gasolero' };

export default async function Invitacion({ params }: PageProps<'/unirse/[codigo]'>) {
  return (
    <Marco titulo="Te invitaron a un viaje">
      <Unirse codigo={(await params).codigo} />
    </Marco>
  );
}

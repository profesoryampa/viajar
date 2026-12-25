import Aplicacion from '@/components/Aplicacion';

// Esta página es igual para todo el mundo y no lleva datos: los viajes se cargan después, desde el dispositivo y la API.
// Por eso se puede guardar para abrir la app sin internet.
export default function Pagina() {
  return <Aplicacion />;
}

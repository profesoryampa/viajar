import * as L from 'leaflet';
import icono from 'leaflet/dist/images/marker-icon.png';
import icono2x from 'leaflet/dist/images/marker-icon-2x.png';
import sombra from 'leaflet/dist/images/marker-shadow.png';

// Leaflet busca las imágenes del marcador junto a su CSS, y al compilar cambian de lugar: hay que indicárselas
const PIN = L.icon({
  iconUrl: icono.src,
  iconRetinaUrl: icono2x.src,
  shadowUrl: sombra.src,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

export { PIN };

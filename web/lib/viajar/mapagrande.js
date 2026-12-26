/* Botón para ver cualquier mapa en pantalla completa. Se hace con CSS porque el iPhone no deja ampliar una parte de la página. */
import * as L from 'leaflet';

L.Popup.mergeOptions({ autoPanPaddingTopLeft: [12, 64], autoPanPaddingBottomRight: [12, 24] }); // que los botones no tapen los globos

let grande = null; // el mapa que está ampliado, con lo que hay que hacer para achicarlo
const achicarMapa = () => {
  if (grande) grande();
};
// avisar(texto) escribe en el cartel que se ve con el mapa ampliado; sin `cartel` no se muestra
function conPantalla(m, cartel = '') {
  const d = m.getContainer(),
    bot = L.DomUtil.create('button', 'mapaBot'),
    pie = L.DomUtil.create('div', 'mapaPie');
  bot.type = 'button';
  pie.setAttribute('role', 'status');
  pie.textContent = cartel;
  const poner = (si) => {
    if (si) achicarMapa();
    grande = si ? () => poner(false) : null;
    d.classList.toggle('mapaGrande', si);
    bot.textContent = si ? '✓ Listo' : '⛶ Pantalla completa';
    m.invalidateSize({ animate: false });
  };
  d.classList.remove('mapaGrande');
  bot.textContent = '⛶ Pantalla completa';
  bot.addEventListener('click', () => poner(!d.classList.contains('mapaGrande')));
  const C = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const caja = L.DomUtil.create('div', 'leaflet-control');
      caja.append(bot);
      L.DomEvent.disableClickPropagation(caja);
      return caja;
    },
  });
  m.addControl(new C());
  if (cartel) {
    L.DomEvent.disableClickPropagation(pie);
    d.append(pie);
  }
  m.on('unload', () => d.classList.contains('mapaGrande') && poner(false));
  return { avisar: (tx) => (pie.textContent = tx || cartel) };
}
// Escape, o «atrás» en Android, achican el mapa sin cerrar el formulario que está debajo
if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !grande) return;
      e.preventDefault();
      e.stopPropagation();
      achicarMapa();
    },
    true,
  );
  document.addEventListener(
    'cancel',
    (e) => {
      if (!grande) return;
      e.preventDefault();
      achicarMapa();
    },
    true,
  );
}

export { achicarMapa, conPantalla };

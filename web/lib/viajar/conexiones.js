import { sorted } from './calculos';
import { Pasaje } from './pasaje';

/* ============ Entre un tramo y el siguiente: ¿hospedaje o conexión? ============ */
const URBANO = ['subte', 'taxi', 'pie'];
function llegada(it) {
  return { fecha: it.fechaFin || it.fecha || '', hora: it.horaFin || ((it.notas || '').match(/llega (\d\d:\d\d)/) || [])[1] || '' };
}
const hospEn = (t, it) =>
  t.items.find(
    (x) =>
      x.clase === 'hospedaje' && misma(x.ciudad, it.destino) && (!it.fecha || !x.fecha || (x.fechaFin || x.fecha) >= llegada(it).fecha),
  );
// el próximo tramo que sale de la ciudad a la que llega este
const sigue = (t, it) => {
  const l = llegada(it);
  return sorted(t.items).find(
    (x) => x !== it && x.clase === 'tramo' && misma(x.origen, it.destino) && (!l.fecha || !x.fecha || x.fecha >= l.fecha),
  );
};
const misma = (a, b) => !!a && !!b && Pasaje.canon(a) === Pasaje.canon(b);

export { URBANO, hospEn, llegada, misma, sigue };

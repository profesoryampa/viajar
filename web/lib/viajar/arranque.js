/* Punto de entrada: conecta los eventos de la página y dibuja la primera pantalla.
   Lo llama components/Aplicacion.tsx cuando ya existe la estructura de la página. */
import { A_BASE, abrirViaje, C_BASE } from './acciones';
import { volcar } from './combinar';
import { A_COPIA } from './copias';
import { A_DIAS } from './dias';
import { A_EQ } from './equipaje';
import { A_ESC } from './escalas';
import { A_FRON } from './fronteras';
import { A_GUIA } from './guia';
import { A_HOSP } from './hospedaje';
import { A_INICIO } from './inicio';
import { A_JUNTOS } from './juntos';
import { A_LLEGAR } from './llegar';
import { A_LUG } from './lugares';
import { A_OFF } from './offline';
import { A_PAGOS } from './pagos';
import { A_SEP } from './pasajeros';
import { A_RES, C_RES } from './reservas';
import { A_PDF } from './resumenpdf';
import { A_REV } from './revisor';
import { A_CEL } from './roamingver';
import { A_SUBTE } from './subte';
import { A_USO, C_USO } from './uso';
import { A_VIS } from './visitas';
import { refreshRates } from './cotizaciones';
import { avisar, confirmar } from './dialogos';
import { Docs } from './docs';
import { $, S, save } from './estado';
import { hoy } from './fechas';
import { Nube } from './nube';
import { Mapas } from './offline';
import { A, C } from './registro';
import { render } from './vistas';

Object.assign(A, {
  ...A_INICIO,
  ...A_USO,
  ...A_REV,
  ...A_DIAS,
  ...A_EQ,
  ...A_ESC,
  ...A_PAGOS,
  ...A_SUBTE,
  ...A_LLEGAR,
  ...A_GUIA,
  ...A_LUG,
  ...A_VIS,
  ...A_RES,
  ...A_SEP,
  ...A_HOSP,
  ...A_FRON,
  ...A_CEL,
  ...A_PDF,
  ...A_COPIA,
  ...A_OFF,
  ...A_JUNTOS,
  ...A_BASE,
});
Object.assign(C, {
  ...C_USO,
  ...C_RES,
  ...C_BASE,
});

let arrancada = false;
async function importar(f) {
  let j;
  try {
    j = JSON.parse(await f.text());
    if (!Array.isArray(j.trips)) throw 0;
  } catch {
    avisar('Ese archivo no sirve', { texto: 'No es una copia hecha con «Exportar copia» de esta app.' });
    return;
  }
  const ts = j.trips.filter((t) => t && t.id && t.nombre);
  if (!ts.length) {
    avisar('La copia está vacía', { texto: 'Ese archivo no tiene ningún viaje para importar.', tipo: 'info' });
    return;
  }
  let n = 0;
  for (const t of ts) {
    t.items = t.items || [];
    t.gastos = t.gastos || [];
    t.viajeros = t.viajeros || [];
    t.id = await Nube.idNube(t.id);
    const i = S.trips.findIndex((x) => x.id === t.id);
    if (i < 0) {
      S.trips.push(t);
      n++;
    } else if (
      await confirmar({
        titulo: `¿Reemplazar «${S.trips[i].nombre}»?`,
        texto: 'Ese viaje ya está en la app. Si lo reemplazás por el de la copia, cambia también para quienes lo comparten.',
        aceptar: 'Reemplazar',
        cancelar: 'Dejar el actual',
        peligro: true,
      })
    ) {
      volcar(S.trips[i], t);
      n++;
    }
  }
  save();
  render();
  if (n)
    avisar(n === 1 ? 'Se importó 1 viaje' : `Se importaron ${n} viajes`, {
      texto: 'Ya están en la lista de viajes.',
      tipo: 'ok',
      aceptar: 'Listo',
    });
}
function arrancar() {
  if (arrancada) return;
  arrancada = true;
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || !A[el.dataset.a]) return;
    if (A[el.dataset.a](el.dataset, el) !== false) {
      save();
      render();
    }
  });
  document.addEventListener('input', (e) => {
    const c = e.target.dataset && e.target.dataset.c;
    if (C[c]) C[c](e.target);
  });
  $('#file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) importar(f);
  });
  // Si hay un viaje en curso o quedó uno abierto, se entra directo a «Hoy»
  const f = hoy(),
    x = S.trips.find((t) => t.desde && t.desde <= f && (t.hasta || t.desde) >= f) || S.trips.find((t) => t.id === S.ult);
  if (x) abrirViaje(x.id);
  render();
  Promise.allSettled([Docs.cargar(), Mapas.cargar()]).then(() => {
    if (!$('#dlg').open) render();
    Nube.arrancar();
  });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // pide al navegador que no borre los datos
  if (!S.rates || Date.now() - S.rates.t > 6 * 36e5)
    refreshRates().then((ok) => {
      if (ok && !$('#dlg').open) render();
    });
}
export { arrancar };

/* Viajar juntos: quiénes tienen acceso al viaje y cómo invitar a otra persona. */
import { avisar, confirmar } from './dialogos';
import { $, V, enc, h } from './estado';
import { Nube, exigir, pedir } from './nube';
import { globo } from './uso';
import { render } from './vistas';

const personas = {}; // por viaje: lista de personas o 'error'
const pedidas = {}; // cuándo se pidió cada lista: alguien pudo sumarse desde entonces
let invitacion = null; // último enlace creado: {viaje,enlace}
async function cargarPersonas(id) {
  pedidas[id] = Date.now();
  try {
    const ps = exigir(await pedir(`viajes/${id}/personas`)).personas;
    if (Array.isArray(personas[id]) && ps.length > personas[id].length) invitacion = null; // ya usaron el enlace
    personas[id] = ps;
  } catch {
    personas[id] = 'error';
  }
  if (V.tab === 'juntos' && V.tripId === id && !$('#dlg').open) render();
}
function tabJuntos(t) {
  if (!Nube.guardado(t.id))
    return `<div class="card"><div class="eti">Viajar juntos</div><p>Para compartirlo, primero tiene que guardarse en la nube.</p><p id="nubeEst" role="status">${Nube.texto()}</p></div>`;
  const ps = personas[t.id];
  if (!ps || Date.now() - pedidas[t.id] > 10000) cargarPersonas(t.id);
  const mio = !Nube.deOtro(t.id),
    inv = invitacion && invitacion.viaje === t.id ? invitacion.enlace : '',
    tx = `Sumate a nuestro viaje «${t.nombre}» en Viajar gasolero: ${inv}`;
  const lista = !ps
    ? '<p class="mute">Cargando…</p>'
    : ps === 'error'
      ? '<p class="mute">Sin conexión: no pude ver quiénes tienen acceso.</p><button data-a="verPersonas">Probar de nuevo</button>'
      : ps
          .map(
            (p) =>
              `<div class="fila"><span class="ico">👤</span><span class="grow"><b>${h(p.nombre)}</b><span class="small mute sub">${h(p.correo)} · ${p.rol === 'dueno' ? 'creó el viaje' : 'puede ver y cambiar todo'}</span></span>${mio && p.rol !== 'dueno' ? `<button class="ghost danger" data-a="quitarPersona" data-id="${p.id}" data-n="${h(p.nombre)}">Quitar</button>` : ''}</div>`,
          )
          .join('');
  return `<div class="colum"><div class="card"><div class="eti">Quiénes lo ven</div>${lista}</div>
    ${
      mio
        ? `<div class="card"><div class="eti">Invitar</div>${
            inv
              ? `<p>Mandale este enlace a quien viaja con vos:</p><input readonly value="${h(inv)}" aria-label="Enlace de invitación" onclick="this.select()">
      <div class="row" style="margin-top:10px"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(tx)}">Enviar por WhatsApp ↗</a><button data-a="copiarEnlace">Copiar enlace</button></div>`
              : '<p>La otra persona ve los mismos tramos, gastos y archivos, y puede cambiarlos.</p><button class="primary" data-a="invitar">👥 Crear enlace de invitación</button>'
          }
      <p class="small mute">Cada enlace sirve para una persona y vence a los 7 días. Tiene que ingresar con su propia cuenta.</p></div>`
        : ''
    }
    <div class="card"><div class="eti">Estado</div><p id="nubeEst" role="status">${Nube.texto()}</p><p class="small mute">Sin internet pueden seguir anotando: al volver la conexión se juntan los cambios. Si dos cambian el mismo dato a la vez, queda el último.</p></div></div>`;
}
const A_JUNTOS = {
  verPersonas() {
    delete personas[V.tripId];
  },
  invitar(d, b) {
    b.disabled = true;
    b.textContent = 'Creando…';
    const viaje = V.tripId;
    pedir(`viajes/${viaje}/invitaciones`, { metodo: 'POST', cuerpo: {} })
      .then(exigir)
      .then((j) => {
        invitacion = { viaje, enlace: location.origin + '/unirse/' + j.codigo };
        render();
      })
      .catch((e) => {
        render();
        avisar('No pude crear el enlace', { texto: e.codigo ? e.message : 'Revisá la conexión y probá de nuevo.' });
      });
    return false;
  },
  copiarEnlace() {
    navigator.clipboard
      .writeText(invitacion.enlace)
      .then(() => globo('✓ Enlace copiado.'))
      .catch(() => avisar('No pude copiar el enlace', { texto: 'Mantené apretado el enlace y elegí Copiar.' }));
    return false;
  },
  quitarPersona(d) {
    const viaje = V.tripId;
    confirmar({
      titulo: `¿Quitarle el acceso a ${d.n}?`,
      texto: 'Deja de ver el viaje y ya no puede cambiarlo. Para que vuelva hay que invitarla de nuevo.',
      aceptar: 'Quitar acceso',
      peligro: true,
    }).then((si) => {
      if (si)
        pedir(`viajes/${viaje}/personas/${d.id}`, { metodo: 'DELETE' })
          .then(exigir)
          .then(() => {
            delete personas[viaje];
            render();
          })
          .catch(() => avisar('No pude quitarle el acceso', { texto: 'Revisá la conexión y probá de nuevo.' }));
    });
    return false;
  },
};

export { A_JUNTOS, tabJuntos };

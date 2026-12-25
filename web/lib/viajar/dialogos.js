/* Diálogos de confirmación y de aviso, con el estilo de la app. Reemplazan a confirm() y alert() del navegador.
   Se abren por encima de cualquier otra ventana y no dependen del resto de la app. */

const ICONOS = {
  pregunta:
    '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.2"/><path d="M12 17.5h.01"/>',
  peligro: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m6 6 1 14h10l1-14"/><path d="M10 11v5"/><path d="M14 11v5"/>',
  error: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  info: '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>',
  ok: '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"/><path d="m8 12.5 3 3 5-6"/>',
};
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let cuenta = 0;

/** Arma y abre el diálogo. Devuelve una promesa con true (aceptó) o false (canceló, Esc o tocó afuera). */
function abrir({ titulo, texto = '', tipo, aceptar, cancelar, peligro }) {
  return new Promise((listo) => {
    const n = ++cuenta,
      d = document.createElement('dialog');
    d.className = 'dialogo ' + tipo;
    d.setAttribute('role', 'alertdialog');
    d.setAttribute('aria-labelledby', 'dialogoT' + n);
    if (texto) d.setAttribute('aria-describedby', 'dialogoX' + n);
    d.innerHTML = `<div class="dialogoIco" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONOS[tipo]}</svg></div>
      <h2 id="dialogoT${n}">${h(titulo)}</h2>
      ${texto ? `<p id="dialogoX${n}">${h(texto)}</p>` : ''}
      <div class="dialogoBot">
        ${cancelar ? `<button type="button" value="no">${h(cancelar)}</button>` : ''}
        <button type="button" value="si" class="${peligro ? 'peligro' : 'primary'}">${h(aceptar)}</button>
      </div>`;
    const cerrar = (valor) => {
      if (d.classList.contains('sale')) return; // ya se está cerrando
      d.returnValue = valor;
      d.classList.add('sale'); // deja ver la animación de salida antes de cerrar
      setTimeout(() => d.close(valor), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 130);
    };
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) cerrar(b.value);
      else if (e.target === d) cerrar('no'); // tocó el fondo
    });
    d.addEventListener('cancel', (e) => {
      e.preventDefault(); // Esc
      cerrar('no');
    });
    d.addEventListener('close', () => {
      d.remove();
      listo(d.returnValue === 'si');
    });
    document.body.append(d);
    d.showModal();
    // Si lo que se confirma no se puede deshacer, Enter no tiene que aceptarlo por accidente
    d.querySelector(peligro && cancelar ? 'button[value=no]' : 'button[value=si]').focus();
  });
}

/**
 * Pregunta antes de hacer algo. Devuelve una promesa con true o false.
 * @param {{titulo: string, texto?: string, aceptar?: string, cancelar?: string, peligro?: boolean}} o
 *   `peligro` es para lo que borra o no se puede deshacer: botón rojo, y el foco empieza en «Cancelar».
 * @returns {Promise<boolean>}
 */
const confirmar = ({ titulo, texto, aceptar = 'Aceptar', cancelar = 'Cancelar', peligro = false }) =>
  abrir({ titulo, texto, aceptar, cancelar, peligro, tipo: peligro ? 'peligro' : 'pregunta' });

/**
 * Muestra un mensaje con un solo botón. La promesa termina cuando lo cierran.
 * @param {string} titulo
 * @param {{texto?: string, tipo?: 'error' | 'info' | 'ok', aceptar?: string}} [o]
 * @returns {Promise<void>}
 */
const avisar = (titulo, { texto, tipo = 'error', aceptar = 'Entendido' } = {}) => abrir({ titulo, texto, aceptar, tipo }).then(() => {});

export { avisar, confirmar };

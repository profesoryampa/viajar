import { sesion } from './sesion';

/* ============ Estado ============ */
// Cada persona tiene su copia en el dispositivo; la base de datos guarda el original (ver nube.js)
const LS = 'viajar.v1:' + sesion.usuario.id;
const $ = (s) => document.querySelector(s);
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const enc = encodeURIComponent;
const uid = () => Math.random().toString(36).slice(2, 10);
const uidViaje = () => crypto.randomUUID(); // los viajes se guardan en la base: su identificador no se puede repetir
let S = Object.assign(
  { trips: [], rates: null, dolar: null, tipoARS: 'tarjeta', manualARS: null, geo: {}, conv: { m: 10000, de: 'ARS', a: 'USD' } },
  (() => {
    try {
      return JSON.parse(localStorage.getItem(LS)) || {};
    } catch {
      return {};
    }
  })(),
);
// Cambió la forma de ubicar ciudades y terminales: lo que se había guardado puede estar mal y se busca de nuevo
if (S.ubic !== 2) {
  S.geo = {};
  delete S.tras;
  S.ubic = 2;
}
let V = { view: 'home', tripId: null, tab: 'hoy', city: null, ab: new Set(), pas: false }; // ab: tarjetas abiertas del itinerario
let alGuardar = () => {};
const ponerAlGuardar = (f) => {
  alGuardar = f;
};
const ponerV = (v) => {
  V = v;
};
const guardarLocal = () => localStorage.setItem(LS, JSON.stringify(S));
const save = () => {
  guardarLocal();
  alGuardar();
};
const trip = () => S.trips.find((t) => t.id === V.tripId);

const MONEDAS = {
  ARS: 'Peso argentino',
  USD: 'Dólar',
  EUR: 'Euro',
  BRL: 'Real',
  CLP: 'Peso chileno',
  UYU: 'Peso uruguayo',
  PYG: 'Guaraní',
  BOB: 'Boliviano',
  PEN: 'Sol',
  COP: 'Peso colombiano',
  MXN: 'Peso mexicano',
  GBP: 'Libra',
};
const TIPOS = {
  avion: '✈️ Avión',
  bus: '🚌 Bus / micro',
  tren: '🚆 Tren',
  auto: '🚗 Auto / alquiler',
  combi: '🚐 Combi / transfer',
  barco: '⛴️ Barco / ferry',
  subte: '🚇 Subte / metro',
  taxi: '🚕 Uber / taxi / remís',
  pie: '🚶 A pie',
  otro: '🧭 Otro',
};
const ESTADOS = ['idea', 'reservado', 'pagado'];
const CATS = ['Comida', 'Transporte urbano', 'Paseos y entradas', 'Compras', 'Otros'];
const DOLARES = { tarjeta: 'Tarjeta', oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', contadoconliqui: 'CCL', cripto: 'Cripto' };

export { $, CATS, DOLARES, ESTADOS, MONEDAS, S, TIPOS, V, enc, guardarLocal, h, ponerAlGuardar, ponerV, save, trip, uid, uidViaje };

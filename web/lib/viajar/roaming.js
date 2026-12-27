/* Internet en el celular fuera de Argentina: qué incluye cada empresa en cada país y qué pack alcanza para las fechas.
   Revisado el 27/12/2026. Planes de Claro y de Movistar, y packs de Movistar y de Tuenti: en sus webs. Packs de Claro y todo lo de Personal:
   en chipv.com.ar (04/11/2026), porque sus webs no los muestran o no se pudieron leer. Solo usa fechas.js, para poder probarlo aparte. */
import { nDias } from './fechas.js';

const CERCA = ['brasil', 'chile', 'paraguay', 'uruguay', 'bolivia'],
  CON_PERU = [...CERCA, 'peru'];
const PAISES = {
  chile: ['Chile', '🇨🇱'],
  peru: ['Perú', '🇵🇪'],
  bolivia: ['Bolivia', '🇧🇴'],
  brasil: ['Brasil', '🇧🇷'],
  paraguay: ['Paraguay', '🇵🇾'],
  uruguay: ['Uruguay', '🇺🇾'],
};
// planes: desde cuántos gigas de abono incluyen esos países, y cuántos gigas dan para usar afuera (sin gb: los del plan)
// packs: p = precio en pesos · sms = [texto, número] · quien = 'abono' o 'recarga' si no es para todos
const EMPRESAS = {
  personal: {
    n: 'Personal',
    app: 'Mi Personal',
    web: 'https://www.personal.com.ar/roaming',
    dudoso: true, // datos de segunda mano: se pide confirmarlos antes de darlos por resueltos
    planes: [
      { desde: 30, gb: 8, ps: CON_PERU },
      { desde: 10, gb: 5, ps: CON_PERU },
      { desde: 5, gb: 3, ps: CON_PERU },
      { desde: 3, gb: 2, ps: CERCA },
    ],
    packs: [
      { n: 'Uruguay, Paraguay y Chile', gb: 5, dias: 7, p: 7500, ps: ['uruguay', 'paraguay', 'chile'], quien: 'abono' },
      { n: 'Brasil, Chile, Paraguay y Uruguay', gb: 2, dias: 7, p: 7500, ps: ['brasil', 'chile', 'paraguay', 'uruguay'], quien: 'abono' },
      { n: 'Brasil, Chile, Paraguay y Uruguay', gb: 5, dias: 15, p: 15000, ps: ['brasil', 'chile', 'paraguay', 'uruguay'], quien: 'abono' },
      { n: 'América y Europa', gb: 2, dias: 7, p: 15900, ps: ['peru'], quien: 'abono' },
      { n: 'América y Europa', gb: 5, dias: 30, p: 32000, ps: ['peru'], quien: 'abono' },
    ],
    suelto: [
      { p: 595, mb: 50, ps: ['brasil', 'chile', 'paraguay', 'uruguay'] },
      { p: 6600, mb: 200, ps: ['peru'] },
    ],
  },
  claro: {
    n: 'Claro',
    app: 'Mi Claro',
    web: 'https://www.claro.com.ar/personas/roaming',
    planes: [
      { desde: 4, ps: CON_PERU },
      { desde: 2, ps: CERCA },
    ],
    packs: [
      { n: 'Limítrofes', gb: 1, dias: 7, p: 4000, ps: CERCA, sms: ['1GBL', '252'] },
      { n: 'América', gb: 3, dias: 15, p: 9000, ps: ['peru'], sms: ['3GB', '252'] },
    ],
  },
  movistar: {
    n: 'Movistar',
    app: 'Mi Movistar',
    web: 'https://www.movistar.com.ar/productos-y-servicios/roaming',
    planes: [
      { desde: 30, gb: 8, ps: CON_PERU },
      { desde: 15, gb: 5, ps: CON_PERU },
      { desde: 8, gb: 3, ps: CON_PERU },
    ],
    packs: [
      { n: 'Limítrofes', gb: 1, dias: 3, p: 6500, ps: CERCA, sms: ['MER1x3', '5678'], smsQuien: 'recarga' },
      { n: 'Limítrofes', gb: 3, dias: 7, p: 10800, ps: CERCA, sms: ['MER3x7', '5678'], smsQuien: 'recarga' },
      { n: 'Mundo', gb: 3, dias: 7, p: 23500, ps: CON_PERU, sms: ['MUN3x7', '5678'], smsQuien: 'recarga' },
      { n: 'Mundo', gb: 5, dias: 15, p: 35200, ps: CON_PERU, sms: ['MUN5x15', '5678'], smsQuien: 'recarga' },
    ],
    dudas: [10], // el abono de 10 GB es para quienes vienen de prepago y su letra chica no nombra el roaming
    ayuda: '+54 11 5321 4212',
    red: { chile: 'Si en Chile no conecta, elijan a mano la red <b>Entel</b>.' },
  },
  tuenti: {
    n: 'Tuenti',
    app: 'la app de Tuenti',
    web: 'https://www.tuenti.com.ar/roaming',
    planes: [],
    packs: [
      { n: 'Limítrofes', gb: 1, dias: 3, p: 6500, ps: CERCA },
      { n: 'Brasil, Chile y Uruguay', gb: 1, dias: 7, p: 7600, ps: ['brasil', 'chile', 'uruguay'] },
      { n: 'Limítrofes', gb: 3, dias: 7, p: 10800, ps: CERCA },
      { n: 'Brasil, Chile y Uruguay', gb: 3, dias: 15, p: 11000, ps: ['brasil', 'chile', 'uruguay'] },
      { n: 'Mundo', gb: 3, dias: 7, p: 23500, ps: CON_PERU },
      { n: 'Mundo', gb: 5, dias: 15, p: 35200, ps: CON_PERU },
    ],
  },
};

// Un pack de 7 días comprado el 10 corta el 17 a la hora en que se compró: cubre un día si vence después de ese día
const packAlcanza = (dias, desde, hasta) => dias > nDias(desde, hasta);
/* c = { emp, modo: 'abono' | 'recarga', gb } · f = { compra, sale, casa }: día para comprarlo, día en que salen del país y víspera de dejar Argentina
   Devuelve est: 'empresa' (falta elegirla) · 'nose' (sin datos) · 'gigas' (falta el tamaño del abono) · 'plan' · 'pack' · 'suelto' (solo por consumo) */
function opcionCel(c, pais, f) {
  if (!c || !c.emp) return { est: 'empresa' };
  const E = EMPRESAS[c.emp];
  if (!E || !PAISES[pais]) return { est: 'nose', E };
  const abono = c.modo === 'abono';
  if (abono && E.planes.length) {
    if (!c.gb) return { est: 'gigas', E };
    const pl = E.planes.find((x) => c.gb >= x.desde);
    if (pl && pl.ps.includes(pais)) return { est: 'plan', E, gb: pl.gb || null, ok: !E.dudoso && !(E.dudas || []).includes(c.gb) };
  }
  const veces = (x) => Math.ceil((nDias(f.compra, f.sale) + 1) / x.dias);
  const l = E.packs
    .filter((x) => x.ps.includes(pais) && (!x.quien || x.quien === (abono ? 'abono' : 'recarga')))
    .map((x) => ({ ...x, veces: veces(x) }))
    .sort((a, b) => a.veces - b.veces || a.p - b.p || b.gb - a.gb);
  if (l.length) {
    const k = l[0];
    return {
      est: 'pack',
      E,
      pack: { ...k, sms: k.sms && (!k.smsQuien || k.smsQuien === (abono ? 'abono' : 'recarga')) ? k.sms : null },
      casa: k.veces === 1 && packAlcanza(k.dias, f.casa, f.sale),
    };
  }
  const s = (E.suelto || []).find((x) => x.ps.includes(pais));
  return s ? { est: 'suelto', E, suelto: s } : { est: 'nose', E };
}

export { EMPRESAS, PAISES, opcionCel, packAlcanza };

/* Elegir un lugar sin tipear la dirección completa: sugerencias al escribir, punto en el mapa,
   ubicación actual o lo copiado de Google Maps. Usa Photon (datos de OpenStreetMap), gratuito y sin clave. */
import * as L from 'leaflet';
import { geocode } from './clima';
import { conTexto, deGoogle } from './enlace';
import { enc, h } from './estado';
import { conPantalla } from './mapagrande';
import { PIN } from './marcador';
import { pedir as pedirApi } from './nube';
import { Pasaje } from './pasaje';
import { norm } from './transporte';
import { Traslados } from './traslados';
import { busquedas, claseLugar, direccionDe, esSeguro, kmEntre, parecido, partirDireccion } from './ubicar';

const Lugares = (() => {
  const RADIO = 0.45,
    API = 'https://photon.komoot.io/';
  const cerca = (p, c, r = RADIO) => Math.abs(p.lat - c.lat) <= r && Math.abs(p.lon - c.lon) <= r;
  let caido = 0; // si no responde, por diez minutos se ofrece directamente el otro buscador
  const traer = async (u, signal) => {
    if (Date.now() - caido < 6e5) throw new Error('caido');
    const c = new AbortController(),
      k = setTimeout(() => c.abort(), 4000),
      f = () => c.abort();
    if (signal) signal.addEventListener('abort', f);
    try {
      const r = await fetch(u, { signal: c.signal });
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).features || [];
    } catch (e) {
      if (!signal || !signal.aborted) caido = Date.now();
      throw e;
    } finally {
      clearTimeout(k);
    }
  };
  // Respaldo si Photon no responde: Nominatim, solo a pedido (no permite sugerencias mientras se escribe)
  const NOM = 'https://nominatim.openstreetmap.org/';
  const deNom = (r, tx = '') => {
    const a = r.address || {},
      via = a.road ? { street: a.road, housenumber: a.house_number } : {},
      esVia = r.class === 'highway' || r.category === 'highway';
    return leer(
      {
        properties: {
          ...via,
          name: esVia || r.name === a.house_number ? (a.house_number ? '' : r.name) : r.name,
          osm_key: esVia ? 'highway' : r.class || r.category,
          osm_value: r.type,
          revisar: true,
          osm_type: (r.osm_type || '')[0]?.toUpperCase(),
          osm_id: r.osm_id,
          locality: a.neighbourhood || a.suburb,
          district: a.city_district || a.suburb,
          city: a.city || a.town || a.village || a.county,
        },
        geometry: { coordinates: [+r.lon, +r.lat] },
      },
      tx,
    );
  };
  const ALT = /\s(\d{1,5})(?=\D*$)/,
    palabras = (s) =>
      (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .match(/[a-z\d]{3,}/g) || [];
  // Nombre legible; si la calle no tiene la altura cargada, conserva la que se escribió y avisa
  function leer(f, tx = '') {
    const p = { ...f.properties },
      [lon, lat] = f.geometry.coordinates;
    if (/^\d+$/.test(p.name || '') && p.street) {
      p.housenumber = p.name;
      p.name = '';
    }
    if (!+p.housenumber && /^\d*$/.test(p.housenumber || '')) p.housenumber = '';
    const calle = p.street ? p.street + (p.housenumber ? ' ' + p.housenumber : '') : '',
      alt = p.osm_key === 'highway' && !/\d/.test(p.name || '') && (tx.match(ALT) || [])[1];
    const t = (p.name || calle) + (alt ? ' ' + alt : ''),
      sub = [p.name ? calle : '', p.locality || p.district, p.city || p.county].filter(
        (x, i, a) => x && x !== p.name && a.indexOf(x) === i,
      );
    return (
      t && {
        lat,
        lon,
        t,
        sub: sub.join(', '),
        txt: [t, ...(p.name && p.name !== p.street ? [calle] : []), p.city || p.county]
          .filter(Boolean)
          .filter((x, i, a) => a.indexOf(x) === i)
          .join(', '),
        aprox: !!alt,
        // por separado, para guardar un lugar con su nombre y su dirección
        nom: p.name && (p.osm_key !== 'highway' || p.osm_value === 'bus_stop') ? p.name : '',
        dir: direccionDe({
          calle: p.street || (p.osm_key === 'highway' && p.osm_value !== 'bus_stop' ? p.name : ''),
          numero: p.housenumber || alt,
          comuna: p.district,
          ciudad: p.city || p.county,
        }),
        calle: p.osm_key === 'highway' || (!!p.street && !p.revisar), // si es segura, o hay que buscarla con direccion()
        clase: claseLugar(p.osm_key, p.osm_value, p.name),
        via: p.street || (p.osm_key === 'highway' ? p.name : ''),
        num: p.housenumber || '',
        // un shopping, un museo o una plaza: si la dirección es la suya, es lo que buscan, y no un local de adentro
        mayor:
          /^(shop:mall|landuse:retail|tourism:|historic:|leisure:|natural:|amenity:(place_of_worship|theatre|arts_centre|marketplace))/.test(
            `${p.osm_key}:${p.osm_value}`,
          ),
        osm: p.osm_id && p.osm_type ? p.osm_type + p.osm_id : '',
      }
    );
  }
  return {
    cerca,
    async buscar(tx, c, signal, r = RADIO) {
      const pedir = (q) =>
        traer(
          `${API}api/?q=${encodeURIComponent(q)}&limit=8&lat=${c.lat}&lon=${c.lon}&bbox=${c.lon - r},${c.lat - r},${c.lon + r},${c.lat + r}`,
          signal,
        );
      // con altura se busca también la calle sola: muchas no tienen los números cargados
      const calle = ALT.test(tx) && tx.split(',')[0].replace(ALT, ' ').trim(),
        rs = await Promise.allSettled([pedir(tx), ...(calle && calle.length > 2 ? [pedir(calle)] : [])]),
        l = rs.flatMap((r) => r.value || []),
        v = new Set();
      if (!l.length && rs.some((r) => r.reason)) throw rs.find((r) => r.reason).reason;
      const w = palabras(calle || ''),
        va = (x) => (w.length && w.every((k) => palabras(x.t).includes(k)) ? (x.aprox ? 1 : /\d/.test(x.t) ? 0 : 2) : 3);
      return l
        .map((f) => leer(f, tx))
        .filter((x) => x && cerca(x, c, r) && !v.has(x.t + x.sub) && v.add(x.t + x.sub))
        .map((x, i) => [va(x), i, x])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map((x) => x[2])
        .slice(0, 5);
    },
    // Prueba de lo más exacto a lo más amplio y se detiene cuando lo encuentra. El primero sale con `seguro` si es ese lugar.
    async buscarMas(tx, c, r = RADIO) {
      const v = new Set(),
        d = partirDireccion(tx),
        l = [],
        ir = (q) =>
          Traslados.pedir(
            `${NOM}search?format=json&addressdetails=1&limit=6&bounded=1&viewbox=${c.lon - r},${c.lat + r},${c.lon + r},${c.lat - r}&q=${encodeURIComponent(q)}`,
          );
      for (const q of busquedas(d)) {
        const rs = await ir(q).catch((e) => {
          if (l.length) return [];
          throw e;
        });
        for (const x of rs.map((y) => deNom(y, d.limpia)))
          if (x && !v.has(x.t + x.sub) && v.add(x.t + x.sub)) l.push({ ...x, p: parecido(x, d) });
        const tope = Math.max(0, ...l.map((x) => x.p));
        if (tope >= (d.numero && d.zona ? 4 : 3) || (l.length && !d.numero)) break;
      }
      l.sort((a, b) => b.p - a.p);
      const m = l[0];
      if (!m) return l;
      m.seguro = esSeguro(m, d);
      if (d.numero && !parecido(m, { ...d, numero: '' })) {
        // apareció por la dirección. Si ahí hay un shopping se dejan de lado sus locales; si hay un local cualquiera, no se
        // da por hecho que sea el que buscan
        if (m.mayor) return l.filter((x) => x === m || x.num !== m.num || x.via !== m.via).slice(0, 5);
        if (m.seguro && m.nom) l.splice(0, 1, { ...m, nom: '', t: `${m.via} ${m.num}`.trim(), sub: '' }, { ...m, seguro: false });
      }
      return l.slice(0, 5);
    },
    // Dónde queda el barrio o la comuna, para mostrar el mapa ahí si no aparece la dirección
    async zona(tx, c, r = RADIO) {
      const { zona } = partirDireccion(tx);
      if (!zona) return null;
      const x = (
        await Traslados.pedir(
          `${NOM}search?format=json&limit=1&bounded=1&viewbox=${c.lon - r},${c.lat + r},${c.lon + r},${c.lat - r}&q=${encodeURIComponent(zona)}`,
        )
      )[0];
      return x ? { lat: +x.lat, lon: +x.lon, nombre: zona } : null;
    },
    async nombrar(p) {
      let l;
      try {
        const f = (await traer(`${API}reverse?lat=${p.lat}&lon=${p.lon}&limit=1`))[0];
        l = f && leer(f);
      } catch {
        const r = await Traslados.pedir(`${NOM}reverse?format=json&zoom=18&addressdetails=1&lat=${p.lat}&lon=${p.lon}`);
        l = r && r.lat && deNom(r);
      }
      return l ? l.txt : '';
    },
    // El mismo lugar en OpenStreetMap, para saber qué es y su dirección: se llama igual y está al lado del punto
    async cercano(p, nombre) {
      const r = 0.006,
        rs = await Traslados.pedir(
          `${NOM}search?format=json&addressdetails=1&limit=5&bounded=1&viewbox=${p.lon - r},${p.lat + r},${p.lon + r},${p.lat - r}&q=${encodeURIComponent(nombre)}`,
          4000,
        ),
        igual = (x) => parecido(x, { nombre }) || (/\S\s+\S/.test(x.nom) && parecido({ ...x, nom: nombre }, { nombre: x.nom }));
      return (
        rs
          .map((y) => deNom(y))
          .filter((x) => x && x.nom && kmEntre(x, p) < 0.5 && igual(x))
          .sort((a, b) => kmEntre(a, p) - kmEntre(b, p))[0] || null
      );
    },
    // La dirección que el lugar tiene cargada en OpenStreetMap. Nominatim la reemplaza por la calle más cercana, que en un
    // shopping puede ser un pasillo: esa solo se usa si no hay otra, sin número y nunca para un cerro o una playa.
    // Si vino de un enlace de Google, la calle más cercana va aparte en `cercana`, para preguntar antes de ponerla.
    async detalle(p) {
      const q = 'format=json&addressdetails=1&accept-language=es&',
        ver = async (u) => [await Traslados.pedir(NOM + u)].flat()[0] || {},
        r = await ver(p.osm ? `lookup?${q}osm_ids=${p.osm}` : `reverse?${q}zoom=18&lat=${p.lat}&lon=${p.lon}`),
        via = (x) => x.road || x.pedestrian || x.footway || '',
        esEse = !!p.osm || !p.enlace; // si no, lo que hay en ese punto es un vecino
      let a = r.address || {},
        g = {};
      if (r.osm_id && esEse) {
        const x = await fetch(`https://api.openstreetmap.org/api/0.6/${r.osm_type}/${r.osm_id}.json`, { signal: AbortSignal.timeout(6000) })
          .then((y) => (y.ok ? y.json() : {}))
          .catch(() => ({}));
        g = (x.elements && x.elements[0].tags) || {};
      }
      const propia = g['addr:street'] || '',
        numero = g['addr:housenumber'] || '',
        abierto = p.clase === 'verde';
      // un lugar grande puede tocar dos municipios: el del enlace es el de su punto
      if (p.enlace && p.osm && !propia) a = (await ver(`reverse?${q}zoom=18&lat=${p.lat}&lon=${p.lon}`)).address || a;
      let calle = propia || (abierto ? '' : via(a));
      if (!calle && !abierto && p.osm && !p.enlace) {
        const b = (await ver(`reverse?${q}zoom=18&lat=${p.lat}&lon=${p.lon}`)).address || {};
        calle = via(b);
        if (!a.city && !a.town) a = b;
      }
      const cercana = p.enlace && !propia ? calle : '';
      return {
        cercana,
        dir: direccionDe({
          calle: cercana ? '' : calle,
          numero,
          comuna: a.city_district || a.suburb || a.neighbourhood,
          ciudad: a.city || a.town || a.village || a.county,
          provincia: p.enlace && a.country_code === 'ar' ? a.state : '',
        }),
      };
    },
    async direccion(p) {
      return (await this.detalle(p)).dir;
    },
  };
})();

/* ---- Campo de formulario ---- */
let lugMapa = null,
  lugN = 0,
  lugT = 0,
  lugCorte = null;
function lugarCampo(f, v, pos) {
  return `<div class="lug" data-lug="${f.k}" data-ciudad="${h(f.ciudad || '')}" ${f.radio ? `data-radio="${f.radio}"` : ''} data-pos="${h(pos ? JSON.stringify(pos) : '')}" data-fijo="${pos ? 1 : ''}"><label for="lug-${f.k}">${f.l}</label>
    <input id="lug-${f.k}" name="${f.k}" value="${h(v)}" autocomplete="off" placeholder="${h(f.ph || '')}">
    <div class="sug" hidden></div><div class="small lugMsg" role="status">${pos ? '✓ Ubicación confirmada' : ''}</div>
    <div class="row"><button type="button" data-a="lugMapa">🗺️ Marcar en el mapa</button><button type="button" data-a="lugAca">📍 Estoy acá</button><button type="button" data-a="lugGoogle">Buscar en Google Maps ↗</button></div>
    <div class="lugAyuda small mute" hidden>En Google Maps toquen <b>Compartir</b> y después <b>Copiar enlace</b>, y péguenlo acá arriba: se marca solo en el mapa. También sirven la dirección copiada o los números del punto, como −24.7892, −65.4103.</div>
    <div class="lugMap" hidden></div></div>`;
}
const lugCaja = (e) => e.closest('.lug'),
  lugIn = (b) => b.querySelector('input'),
  lugMsg = (b, t, mal) => {
    const m = b.querySelector('.lugMsg');
    m.textContent = t;
    m.classList.toggle('neg', !!mal);
    if (lugMapa && lugMapa.b === b) lugMapa.cartel.avisar(t);
  };
const lugRadio = (b) => +b.dataset.radio || undefined;
const lugPos = (b) => (b.dataset.pos ? JSON.parse(b.dataset.pos) : null);
const lugSug = (b, html) => {
  const s = b.querySelector('.sug');
  s.innerHTML = html;
  s.hidden = !html;
};
const lugCiudad = async (b) => {
  const e = b.closest('form').elements.ciudad,
    c = b.dataset.ciudad || (e && e.value.trim());
  return c ? geocode(Pasaje.canon(c)) : null;
};
// Deja el punto confirmado; p.txt es el texto que se guarda con él
function lugPoner(b, p, msg) {
  lugN++;
  clearTimeout(lugT);
  lugSug(b, '');
  b.querySelector('.lugAyuda').hidden = true;
  lugIn(b).value = p.txt;
  b.dataset.pos = JSON.stringify({ lat: p.lat, lon: p.lon });
  b.dataset.fijo = p.libre ? '' : 1; // el texto lo escribieron o lo eligieron: no cambia al acomodar el punto
  lugVer(b, p);
  lugMsg(b, msg || '✓ Ubicación confirmada. Si no es justo ahí, corran el punto en el mapa.');
  b.dispatchEvent(new CustomEvent('lugar', { bubbles: true, detail: p })); // para completar el resto del formulario
}
async function lugPunto(b, p, nombre) {
  // desde coordenadas: se le busca un nombre
  const c = await lugCiudad(b).catch(() => null);
  if (!b.isConnected) return;
  if (c && !Lugares.cerca(p, c, lugRadio(b))) {
    lugMsg(b, `Ese punto queda lejos de ${b.dataset.ciudad || c.nombre}: elijan uno en la ciudad.`, 1);
    return;
  }
  const antes = lugPos(b),
    lejos = !!antes && kmEntre(antes, p) > 0.3,
    tx = lugIn(b).value.trim(),
    buscada = !antes && tx && b.dataset.buscado === tx && partirDireccion(tx).numero; // la escribieron, pero no figura en el mapa
  if (!nombre && tx && (buscada || (antes && !lejos && b.dataset.fijo))) {
    lugPoner(b, { ...p, txt: tx, nom: '' }, '✓ Punto marcado en el mapa.');
    return;
  }
  lugPoner(b, { ...p, txt: nombre || 'Punto en el mapa', nom: nombre || '', lejos, libre: !nombre });
  if (nombre) return;
  const n = lugN,
    t = await Lugares.nombrar(p).catch(() => '');
  if (t && n === lugN && b.isConnected) lugIn(b).value = t;
}
function lugVer(b, p, zoom = 16) {
  const d = b.querySelector('.lugMap');
  if (!d) return false;
  if (lugMapa && lugMapa.b !== b) {
    lugMapa.m.remove();
    lugMapa.b.querySelector('.lugMap').hidden = true;
    lugMapa = null;
  }
  d.hidden = false;
  if (!lugMapa) {
    const m = L.map(d).setView([p.lat, p.lon], zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    lugMapa = { b, m, k: null, cartel: conPantalla(m, 'Toquen el mapa donde está el lugar.') };
    m.on('click', (e) => lugPunto(b, { lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.wrap().lng.toFixed(6) }));
  } else if (!b.dataset.pos || !lugMapa.k || !lugMapa.m.getBounds().contains([p.lat, p.lon]))
    lugMapa.m.setView([p.lat, p.lon], Math.max(zoom, lugMapa.m.getZoom()));
  if (b.dataset.pos) {
    if (lugMapa.k) lugMapa.k.setLatLng([p.lat, p.lon]);
    else {
      lugMapa.k = L.marker([p.lat, p.lon], { draggable: true, icon: PIN }).addTo(lugMapa.m);
      lugMapa.k.on('dragend', (e) => {
        const q = e.target.getLatLng();
        lugPunto(b, { lat: +q.lat.toFixed(6), lon: +q.lng.toFixed(6) });
      });
    }
  }
  return true;
}
async function lugEscribe(b, pegado) {
  const n = ++lugN,
    vivo = () => n === lugN && b.isConnected,
    tx = lugIn(b).value.trim();
  clearTimeout(lugT);
  if (lugCorte) lugCorte.abort();
  b.dataset.pos = '';
  lugMsg(b, '');
  lugSug(b, '');
  if (lugMapa && lugMapa.b === b && lugMapa.k) {
    lugMapa.k.remove();
    lugMapa.k = null;
  }
  const g = deGoogle(tx);
  if (g) {
    if (!g.enlace) lugPunto(b, g);
    else if (pegado) lugEnlace(b, g);
    else lugT = setTimeout(() => lugEnlace(b, g), 600); // algunos teclados pegan como si escribieran
    return;
  }
  const q = partirDireccion(tx).limpia;
  if (q.length < 3) return;
  if (pegado) {
    lugYa(b);
    return;
  }
  lugT = setTimeout(async () => {
    try {
      const c = await lugCiudad(b);
      if (!vivo()) return;
      if (!c) {
        lugMsg(b, 'Primero completen la ciudad.', 1);
        return;
      }
      lugCorte = new AbortController();
      lugMsg(b, 'Buscando…');
      const r = await Lugares.buscar(q, c, lugCorte.signal, lugRadio(b));
      if (!vivo()) return;
      lugLista(b, r);
    } catch {
      if (!vivo()) return;
      lugMsg(b, '');
      lugSug(b, `<button type="button" class="primary" data-a="lugBuscar">🔎 Buscar «${h(q)}» y marcarlo en el mapa</button>`);
    }
  }, 400);
}
// Un enlace de Google Maps: el nombre y el punto los pone el enlace; qué es y su dirección, OpenStreetMap
async function lugEnlace(b, g) {
  const n = ++lugN,
    vivo = () => n === lugN && b.isConnected,
    falla = (tx) => {
      b.querySelector('.lugAyuda').hidden = false;
      lugMsg(b, tx, 1);
    };
  clearTimeout(lugT);
  if (lugCorte) lugCorte.abort();
  lugSug(b, '');
  if (g.corto) {
    lugMsg(b, 'Abriendo el enlace de Google Maps…');
    const r = await pedirApi('enlace', { metodo: 'POST', cuerpo: { url: g.url }, limite: 15000 }).catch(() => null);
    if (!vivo()) return;
    const x = r && r.ok && r.j && deGoogle(r.j.url);
    if (!x || x.corto || x.vacio) {
      if (g.resto) lugYa(b, g.resto);
      else
        falla(r ? `${(r.j && r.j.error) || 'No pude abrir ese enlace'}.` : 'Para abrir el enlace hace falta internet. Prueben de nuevo.');
      return;
    }
    g = conTexto(x, g.resto);
  }
  if (g.vacio) {
    falla('Ese enlace no dice qué lugar es. Abran el lugar en Google Maps y copien el enlace desde «Compartir».');
    return;
  }
  const todo = [g.nombre, g.dir].filter(Boolean).join(', ');
  if (g.lat === undefined) {
    // compartido desde el celular: dice qué es, pero no trae el punto
    lugIn(b).value = todo;
    lugYa(b, todo, g);
    return;
  }
  if (!todo) {
    lugPunto(b, g);
    return;
  }
  lugMsg(b, 'Marcando el lugar en el mapa…');
  const c = await lugCiudad(b).catch(() => null);
  if (!vivo()) return;
  if (c && !Lugares.cerca(g, c, lugRadio(b))) {
    lugMsg(
      b,
      `Ese enlace es de «${g.nombre || g.dir}», que queda a ${Math.round(kmEntre(c, g))} km de ${b.dataset.ciudad || c.nombre}. Cárguenlo desde la ciudad que corresponde.`,
      1,
    );
    return;
  }
  const o = g.nombre ? await Lugares.cercano(g, g.nombre).catch(() => null) : null;
  if (!vivo()) return;
  lugPoner(
    b,
    {
      lat: g.lat,
      lon: g.lon,
      txt: b.dataset.lug === 'busca' ? g.nombre || g.dir : todo,
      nom: g.nombre,
      dir: g.dir,
      calle: !!g.dir,
      clase: o ? o.clase : claseLugar('', '', g.nombre).replace('otro', ''),
      osm: o ? o.osm : '',
      enlace: true,
    },
    `✓ Marcado en el mapa: ${g.nombre || g.dir}, en el punto exacto de Google Maps.`,
  );
}
// Buscar de una vez lo que escribieron o pegaron, marcarlo en el mapa y mostrar aparte lo parecido.
// `g` es lo que dijo un enlace de Google sin el punto: su nombre y su dirección mandan
async function lugYa(b, tx = lugIn(b).value.trim(), g = null) {
  const e = !g && deGoogle(tx);
  if (e && e.enlace) return lugEnlace(b, e);
  const n = ++lugN,
    vivo = () => n === lugN && b.isConnected,
    d = partirDireccion(tx);
  clearTimeout(lugT);
  if (lugCorte) lugCorte.abort();
  b.dataset.buscado = tx;
  lugSug(b, '');
  lugMsg(b, 'Buscando en el mapa…');
  let c;
  try {
    c = await lugCiudad(b);
    if (!vivo()) return;
    if (!c) {
      lugMsg(b, 'Primero completen la ciudad.', 1);
      return;
    }
    const [p, ...otros] = await Lugares.buscarMas(tx, c, lugRadio(b));
    if (!vivo()) return;
    if (p && p.seguro) {
      // si escribieron la calle y el mapa tiene otra, vale la que escribieron
      const calle = d.calle && !parecido(p, { calle: d.calle, numero: d.numero }),
        z = g || (calle ? { dir: conTexto({}, tx).dir } : null),
        que = z ? tx : [p.t, p.sub].filter(Boolean).join(', ');
      lugPoner(
        b,
        {
          ...p,
          ...(d.numero || z ? { txt: tx } : {}),
          ...(z && z.nombre ? { nom: z.nombre } : {}),
          ...(z && z.dir ? { dir: z.dir, calle: true } : {}),
        },
        p.aprox
          ? `✓ Marqué la calle (${que}), pero la altura no figura en el mapa: corran el punto hasta el lugar.`
          : `✓ Marcado en el mapa: ${que}. Si no es justo ahí, corran el punto.`,
      );
      if (otros.length) lugLista(b, otros, '¿No es ese? También encontré:');
      return;
    }
    if (p) {
      lugLista(b, [p, ...otros], 'No estoy seguro de cuál es. Elíjanlo y se marca en el mapa:');
      return;
    }
  } catch {
    if (vivo()) lugMsg(b, 'No pude buscar ahora. Pueden marcarlo en el mapa o guardar la dirección así como está.');
    return;
  }
  // No figura: se guarda lo que escribieron y se abre el mapa en el barrio para que lo marquen
  if (d.numero || g)
    b.dispatchEvent(
      new CustomEvent('lugarsin', {
        bubbles: true,
        detail: g ? { nom: g.nombre, dir: g.dir } : { dir: [`${d.calle} ${d.numero}`, d.zona].filter(Boolean).join(', ') },
      }),
    );
  const z = await Lugares.zona(tx, c, lugRadio(b)).catch(() => null);
  if (!vivo()) return;
  lugVer(b, z || c, z ? 15 : 13);
  lugMsg(
    b,
    `No encontré ese lugar en el mapa. ${z ? `Esto es ${z.nombre}: t` : 'T'}oquen el punto donde queda, o peguen sus números de Google Maps.`,
  );
}
function lugLista(b, r, titulo = '') {
  if (!r.length) {
    lugSug(b, '');
    lugMsg(b, 'No encontré ese lugar. Márquenlo en el mapa o búsquenlo en Google Maps.');
    return;
  }
  if (!titulo) lugMsg(b, '');
  else if (!lugPos(b)) lugMsg(b, titulo);
  lugSug(
    b,
    (titulo && lugPos(b) ? `<div class="small mute">${titulo}</div>` : '') +
      r
        .map(
          (x) =>
            `<button type="button" data-a="lugElegir" data-p="${h(JSON.stringify(x))}">📍 <b>${h(x.t)}</b>${x.sub ? `<span class="small mute"> ${h(x.sub)}</span>` : ''}</button>`,
        )
        .join(''),
  );
}
document.addEventListener('input', (e) => {
  const b = e.target.closest && e.target.closest('.lug');
  if (b) lugEscribe(b, /^insertFrom(Paste|Drop)/.test(e.inputType || ''));
});
// Al copiar de Google Maps el nombre y la dirección vienen en renglones distintos: se separan con una coma
document.addEventListener('paste', (e) => {
  const x = e.target.closest && e.target.closest('.lug input'),
    tx = x && e.clipboardData ? e.clipboardData.getData('text').trim() : '';
  if (!/[\r\n]/.test(tx)) return;
  e.preventDefault();
  x.setRangeText(tx.replace(/\s*[\r\n]+\s*/g, ', '), x.selectionStart, x.selectionEnd, 'end');
  x.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
});
// ¿Queda algo por buscar? Escribieron un lugar y todavía no está marcado
const lugFalta = (b) => {
  const tx = lugIn(b).value.trim();
  return tx.length > 2 && !b.dataset.pos && b.dataset.buscado !== tx && !deGoogle(tx);
};
// Enter busca el lugar en vez de guardar el formulario a medio hacer
document.addEventListener('keydown', (e) => {
  const b = e.key === 'Enter' && !e.isComposing && e.target.closest && e.target.matches('.lug input') && lugCaja(e.target);
  if (!b || !lugFalta(b)) return;
  e.preventDefault();
  const s = b.querySelector('.sug [data-a=lugElegir]');
  if (s) s.click();
  else lugYa(b);
});
// Si pasan a otro campo sin haber elegido, se busca solo. La espera deja que llegue el toque a una sugerencia o a un botón
document.addEventListener('change', (e) => {
  const b = e.target.closest && e.target.closest('.lug');
  if (!b) return;
  setTimeout(async () => {
    const dlg = b.closest('dialog'),
      libre = () => b.isConnected && (!dlg || dlg.open) && lugFalta(b) && !b.querySelector('.sug [data-a=lugElegir]');
    if (libre() && (await lugCiudad(b).catch(() => null)) && libre()) lugYa(b);
  }, 300);
});
const A_LUG = {
  lugBuscar(d, el) {
    lugYa(lugCaja(el));
    return false;
  },
  lugElegir(d, el) {
    const p = JSON.parse(d.p);
    lugPoner(lugCaja(el), p, p.aprox ? '✓ Calle encontrada, pero no la altura exacta: corran el punto en el mapa hasta el lugar.' : '');
    return false;
  },
  lugMapa(d, el) {
    const b = lugCaja(el),
      p = lugPos(b);
    if (p) {
      lugVer(b, p);
      return false;
    }
    lugCiudad(b)
      .then((c) => {
        if (!b.isConnected) return;
        if (!c) {
          lugMsg(b, 'Primero completen la ciudad.', 1);
          return;
        }
        lugMsg(b, lugVer(b, c, 13) ? 'Toquen el mapa donde está el lugar.' : 'El mapa necesita internet.');
      })
      .catch(() => lugMsg(b, 'El mapa necesita internet.', 1));
    return false;
  },
  lugAca(d, el) {
    const b = lugCaja(el);
    if (!navigator.geolocation) {
      lugMsg(b, 'Este dispositivo no da la ubicación.', 1);
      return false;
    }
    lugMsg(b, 'Buscando dónde están…');
    const n = ++lugN;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (n === lugN && b.isConnected) lugPunto(b, { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) });
      },
      (e) => {
        if (n === lugN && b.isConnected)
          lugMsg(
            b,
            e.code === 1
              ? 'No hay permiso para usar la ubicación: actívenlo en el navegador o marquen el lugar en el mapa.'
              : 'No pude obtener la ubicación. Prueben marcarla en el mapa.',
            1,
          );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
    return false;
  },
  lugGoogle(d, el) {
    const b = lugCaja(el),
      e = b.closest('form').elements.ciudad,
      c = b.dataset.ciudad || (e ? e.value.trim() : ''),
      x = lugIn(b).value.trim();
    b.querySelector('.lugAyuda').hidden = false;
    window.open(
      'https://www.google.com/maps/search/?api=1&query=' + enc([x, norm(x).includes(norm(c)) ? '' : c].filter(Boolean).join(', ')),
      '_blank',
      'noopener',
    );
    return false;
  },
};

export { A_LUG, Lugares, lugPos, lugYa, lugarCampo };

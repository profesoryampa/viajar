/* Elegir un lugar sin tipear la dirección completa: sugerencias al escribir, punto en el mapa,
   ubicación actual o lo copiado de Google Maps. Usa Photon (datos de OpenStreetMap), gratuito y sin clave. */
import * as L from 'leaflet';
import { geocode } from './clima';
import { enc, h } from './estado';
import { PIN } from './marcador';
import { Pasaje } from './pasaje';
import { norm } from './transporte';
import { Traslados } from './traslados';
import { claseLugar, direccionDe } from './ubicar';

const Lugares = (() => {
  const RADIO = 0.45,
    API = 'https://photon.komoot.io/';
  const cerca = (p, c, r = RADIO) => Math.abs(p.lat - c.lat) <= r && Math.abs(p.lon - c.lon) <= r;
  const valido = (a, b) => (Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: +(+a).toFixed(6), lon: +(+b).toFixed(6) } : null);
  // Enlace o coordenadas de Google Maps → {lat,lon,nombre} | {corto,resto} | null
  function deGoogle(tx) {
    let s = tx.trim();
    try {
      s = decodeURIComponent(s.replace(/\+/g, ' '));
    } catch {}
    const n = '(-?\\d{1,3}\\.\\d+)',
      url = /https?:\/\/\S*(google\.[a-z.]+\/maps|maps\.google\.|goo\.gl|share\.google)/i.test(s);
    if (url) {
      const m =
        s.match(new RegExp(`!3d${n}!4d${n}`)) ||
        s.match(new RegExp(`[?&](?:q|query|ll|destination|daddr)=(?:loc:)?${n}, ?${n}`)) ||
        s.match(new RegExp(`@${n},${n}`));
      if (m) {
        const p = valido(m[1], m[2]),
          x = s.match(/\/place\/([^/@]+)/);
        return p && { ...p, nombre: x && !/^[-\d.,°'" NSEOW]+$/.test(x[1]) ? x[1].trim() : '' };
      }
      return {
        corto: true,
        resto: tx
          .replace(/https?:\/\/\S+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      };
    }
    const m = s.match(new RegExp(`^\\(?${n}\\s*[,; ]\\s*${n}\\)?$`));
    if (m) return valido(m[1], m[2]);
    const g = s.match(/^(\d+)°(\d+)['′]([\d.]+)["″]\s*([NS])[ ,]+(\d+)°(\d+)['′]([\d.]+)["″]\s*([EWO])$/i);
    if (g) {
      const v = (a, b, c, z) => (+a + b / 60 + c / 3600) * (/[SWO]/i.test(z) ? -1 : 1);
      return valido(v(g[1], g[2], g[3], g[4]), v(g[5], g[6], g[7], g[8]));
    }
    return null;
  }
  let caido = 0; // si no responde, por un minuto se ofrece directamente el otro buscador
  const traer = async (u, signal) => {
    if (Date.now() - caido < 6e4) throw new Error('caido');
    const c = new AbortController(),
      k = setTimeout(() => c.abort(), 6000),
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
        clase: claseLugar(p.osm_key, p.osm_value),
        osm: p.osm_id && p.osm_type ? p.osm_type + p.osm_id : '',
      }
    );
  }
  return {
    cerca,
    deGoogle,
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
    async buscarMas(tx, c, r = RADIO) {
      const v = new Set(),
        ir = (q) =>
          Traslados.pedir(
            `${NOM}search?format=json&addressdetails=1&limit=6&bounded=1&viewbox=${c.lon - r},${c.lat + r},${c.lon + r},${c.lat - r}&q=${encodeURIComponent(q)}`,
          );
      let l = await ir(tx);
      const sin = tx.replace(/^\s*(barrio|b[°ºo]\.?)\s+/i, '');
      if (!l.length && sin !== tx) l = await ir(sin); // muchos barrios figuran como «B°»
      return l
        .map((r) => deNom(r, tx))
        .filter((x) => x && !v.has(x.t + x.sub) && v.add(x.t + x.sub))
        .slice(0, 5);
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
    // La dirección que el lugar tiene cargada en OpenStreetMap. Nominatim la reemplaza por la calle más cercana, que en un
    // shopping puede ser un pasillo: esa solo se usa si no hay otra, sin número y nunca para un cerro o una playa
    async direccion(p) {
      const q = 'format=json&addressdetails=1&accept-language=es&',
        ver = async (u) => [await Traslados.pedir(NOM + u)].flat()[0] || {},
        r = await ver(p.osm ? `lookup?${q}osm_ids=${p.osm}` : `reverse?${q}zoom=18&lat=${p.lat}&lon=${p.lon}`),
        via = (x) => x.road || x.pedestrian || x.footway || '';
      let a = r.address || {},
        g = {};
      if (r.osm_id) {
        const x = await fetch(`https://api.openstreetmap.org/api/0.6/${r.osm_type}/${r.osm_id}.json`, { signal: AbortSignal.timeout(6000) })
          .then((y) => (y.ok ? y.json() : {}))
          .catch(() => ({}));
        g = (x.elements && x.elements[0].tags) || {};
      }
      const propia = g['addr:street'] || '',
        numero = g['addr:housenumber'] || '',
        abierto = p.clase === 'verde';
      let calle = propia || (abierto ? '' : via(a));
      if (!calle && !abierto && p.osm) {
        const b = (await ver(`reverse?${q}zoom=18&lat=${p.lat}&lon=${p.lon}`)).address || {};
        calle = via(b);
        if (!a.city && !a.town) a = b;
      }
      return direccionDe({
        calle,
        numero,
        comuna: a.city_district || a.suburb || a.neighbourhood,
        ciudad: a.city || a.town || a.village || a.county,
      });
    },
  };
})();

/* ---- Campo de formulario ---- */
let lugMapa = null,
  lugN = 0,
  lugT = 0,
  lugCorte = null;
function lugarCampo(f, v, pos) {
  return `<div class="lug" data-lug="${f.k}" data-ciudad="${h(f.ciudad || '')}" ${f.radio ? `data-radio="${f.radio}"` : ''} data-pos="${h(pos ? JSON.stringify(pos) : '')}"><label for="lug-${f.k}">${f.l}</label>
    <input id="lug-${f.k}" name="${f.k}" value="${h(v)}" autocomplete="off" placeholder="${h(f.ph || '')}">
    <div class="sug" hidden></div><div class="small lugMsg" role="status">${pos ? '✓ Ubicación confirmada' : ''}</div>
    <div class="row"><button type="button" data-a="lugMapa">🗺️ Marcar en el mapa</button><button type="button" data-a="lugAca">📍 Estoy acá</button><button type="button" data-a="lugGoogle">Buscar en Google Maps ↗</button></div>
    <div class="lugAyuda small mute" hidden>En Google Maps mantengan apretado el lugar (en la compu, clic derecho), copien los números que aparecen, como −24.7892, −65.4103, y péguenlos acá arriba. También sirve el enlace largo de la barra del navegador.</div>
    <div class="lugMap" hidden></div></div>`;
}
const lugCaja = (e) => e.closest('.lug'),
  lugIn = (b) => b.querySelector('input'),
  lugMsg = (b, t, mal) => {
    const m = b.querySelector('.lugMsg');
    m.textContent = t;
    m.classList.toggle('neg', !!mal);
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
  lugMsg(b, msg || '✓ Ubicación confirmada. Si no es justo ahí, corran el punto en el mapa.');
  lugVer(b, p);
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
  lugPoner(b, { ...p, txt: nombre || 'Punto en el mapa', nom: nombre || '' });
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
    lugMapa = { b, m, k: null };
    m.on('click', (e) => lugPunto(b, { lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.wrap().lng.toFixed(6) }));
  } else lugMapa.m.setView([p.lat, p.lon], Math.max(zoom, lugMapa.m.getZoom()));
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
async function lugEscribe(b) {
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
  const g = Lugares.deGoogle(tx);
  let q = tx;
  if (g && !g.corto) {
    lugPunto(b, g, g.nombre);
    return;
  }
  if (g) {
    q = g.resto;
    if (!q) {
      b.querySelector('.lugAyuda').hidden = false;
      lugMsg(b, 'Ese enlace corto no trae la ubicación. Peguen los números del lugar, como se explica abajo.', 1);
      return;
    }
  }
  if (q.length < 3) return;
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
      lugSug(b, `<button type="button" data-a="lugBuscar">🔎 Buscar «${h(q)}»</button>`);
    }
  }, 400);
}
function lugLista(b, r) {
  if (!r.length) {
    lugSug(b, '');
    lugMsg(b, 'No encontré ese lugar. Márquenlo en el mapa o búsquenlo en Google Maps.');
    return;
  }
  lugMsg(b, '');
  lugSug(
    b,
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
  if (b) lugEscribe(b);
});
const A_LUG = {
  lugBuscar(d, el) {
    const b = lugCaja(el),
      n = ++lugN,
      tx = lugIn(b).value.trim(),
      g = Lugares.deGoogle(tx),
      vivo = () => n === lugN && b.isConnected;
    lugSug(b, '');
    lugMsg(b, 'Buscando…');
    (async () => {
      try {
        const c = await lugCiudad(b),
          r = await Lugares.buscarMas(g && g.corto ? g.resto : tx, c, lugRadio(b));
        if (vivo()) lugLista(b, r);
      } catch {
        if (vivo()) lugMsg(b, 'No pude buscar ahora. Pueden marcarlo en el mapa o guardar la dirección así como está.');
      }
    })();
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

export { A_LUG, Lugares, lugPos, lugarCampo };

/* Lee una captura de un pasaje (vuelo, bus, tren, barco) y extrae los datos del tramo.
   El reconocimiento de texto corre en el dispositivo: la imagen no se envía a ningún servidor. */
const Pasaje=(()=>{
const IATA={EZE:'Buenos Aires',AEP:'Buenos Aires',BUE:'Buenos Aires',COR:'Córdoba',MDZ:'Mendoza',SLA:'Salta',JUJ:'San Salvador de Jujuy',TUC:'Tucumán',IGR:'Puerto Iguazú',BRC:'Bariloche',USH:'Ushuaia',FTE:'El Calafate',NQN:'Neuquén',ROS:'Rosario',MDQ:'Mar del Plata',PSS:'Posadas',CNQ:'Corrientes',RES:'Resistencia',REL:'Trelew',CRD:'Comodoro Rivadavia',PMY:'Puerto Madryn',RGL:'Río Gallegos',RGA:'Río Grande',UAQ:'San Juan',LUQ:'San Luis',IRJ:'La Rioja',CTC:'Catamarca',SDE:'Santiago del Estero',FMA:'Formosa',BHI:'Bahía Blanca',AFA:'San Rafael',CPC:'San Martín de los Andes',EQS:'Esquel',RSA:'Santa Rosa',
SCL:'Santiago de Chile',ANF:'Antofagasta',IQQ:'Iquique',CJC:'Calama',PMC:'Puerto Montt',PUQ:'Punta Arenas',LSC:'La Serena',CCP:'Concepción',MVD:'Montevideo',PDP:'Punta del Este',ASU:'Asunción',GRU:'São Paulo',CGH:'São Paulo',VCP:'Campinas',GIG:'Rio de Janeiro',SDU:'Rio de Janeiro',FLN:'Florianópolis',IGU:'Foz do Iguaçu',CWB:'Curitiba',POA:'Porto Alegre',SSA:'Salvador de Bahía',REC:'Recife',MCZ:'Maceió',NAT:'Natal',FOR:'Fortaleza',BPS:'Porto Seguro',BSB:'Brasília',LIM:'Lima',CUZ:'Cusco',AQP:'Arequipa',VVI:'Santa Cruz de la Sierra',LPB:'La Paz',CBB:'Cochabamba',BOG:'Bogotá',MDE:'Medellín',CTG:'Cartagena',ADZ:'San Andrés',CLO:'Cali',UIO:'Quito',GYE:'Guayaquil',PTY:'Ciudad de Panamá',MEX:'Ciudad de México',CUN:'Cancún',PUJ:'Punta Cana',HAV:'La Habana',MIA:'Miami',MCO:'Orlando',JFK:'Nueva York',EWR:'Nueva York',LAX:'Los Ángeles',
MAD:'Madrid',BCN:'Barcelona',FCO:'Roma',CIA:'Roma',MXP:'Milán',CDG:'París',ORY:'París',LHR:'Londres',LGW:'Londres',STN:'Londres',LIS:'Lisboa',AMS:'Ámsterdam',FRA:'Fráncfort'};
const CIUDADES=[...new Set(Object.values(IATA)),'Tilcara','Humahuaca','Purmamarca','Cafayate','La Quiaca','Orán','Tartagal','Termas de Río Hondo','Villa Carlos Paz','Villa María','Río Cuarto','Merlo','La Plata','Tandil','Pinamar','Villa Gesell','Necochea','Junín','San Nicolás','Santa Fe','Paraná','Concordia','Gualeguaychú','Colón','Rafaela','El Bolsón','Villa La Angostura','El Chaltén','Las Grutas','Viedma','Cipolletti','Malargüe','Uspallata','Viña del Mar','Valparaíso','San Pedro de Atacama','Arica','Pucón','Colonia del Sacramento','Piriápolis','Encarnación','Ciudad del Este','Villazón','Uyuni','Potosí','Sucre','Copacabana','Puno','Balneário Camboriú','Búzios'];
const ALIAS={'Buenos Aires':['ezeiza','aeroparque','retiro','capital federal','caba'],'Santiago de Chile':['santiago'],'San Salvador de Jujuy':['jujuy'],'Rio de Janeiro':['galeao'],'São Paulo':['guarulhos','san pablo'],'Tucumán':['san miguel de tucuman'],'Puerto Iguazú':['iguazu'],'Colonia del Sacramento':['colonia'],'Bariloche':['san carlos de bariloche']};
// [texto buscado, nombre, medio, código de vuelo]
const EMPRESAS=[['jetsmart','JetSMART','avion','JA|WJ|JZ'],['flybondi','Flybondi','avion','FO'],['aerolineas argentinas','Aerolíneas Argentinas','avion','AR'],['latam','LATAM','avion','LA|JJ|LP|4C'],['sky airline','SKY','avion','H2|H8'],['gol linhas','GOL','avion','G3'],['azul linhas','Azul','avion','AD'],['avianca','Avianca','avion','AV'],['copa airlines','Copa','avion','CM'],['iberia','Iberia','avion','IB'],['air europa','Air Europa','avion','UX'],['american airlines','American Airlines','avion','AA'],['paranair','Paranair','avion','ZP'],['boliviana de aviacion','BoA','avion','OB'],['ryanair','Ryanair','avion','FR'],['vueling','Vueling','avion','VY'],
['flecha bus','Flecha Bus','bus'],['flechabus','Flecha Bus','bus'],['andesmar','Andesmar','bus'],['via bariloche','Vía Bariloche','bus'],['chevallier','Chevallier','bus'],['cata internacional','CATA Internacional','bus'],['crucero del norte','Crucero del Norte','bus'],['rapido internacional','El Rápido Internacional','bus'],['rapido argentino','El Rápido Argentino','bus'],['balut','Balut','bus'],['la veloz del norte','La Veloz del Norte','bus'],['plusmar','Plusmar','bus'],['tigre iguazu','Tigre Iguazú','bus'],['expreso singer','Expreso Singer','bus'],['urquiza','Urquiza','bus'],['tramat','Tramat','bus'],['central argentino','Central Argentino','bus'],['turbus','Turbus','bus'],['pullman bus','Pullman Bus','bus'],['plataforma 10','Plataforma 10','bus'],['busbud','Busbud','bus'],['cruz del sur','Cruz del Sur','bus'],['buquebus','Buquebus','barco'],['colonia express','Colonia Express','barco'],['trenes argentinos','Trenes Argentinos','tren']];
const MES={ene:1,enero:1,jan:1,january:1,feb:2,febrero:2,february:2,mar:3,marzo:3,march:3,abr:4,abril:4,apr:4,april:4,may:5,mayo:5,jun:6,junio:6,june:6,jul:7,julio:7,july:7,ago:8,agosto:8,aug:8,august:8,sep:9,sept:9,set:9,septiembre:9,setiembre:9,september:9,oct:10,octubre:10,october:10,nov:11,noviembre:11,november:11,dic:12,diciembre:12,dec:12,december:12};
const meses=Object.keys(MES).sort((a,b)=>b.length-a.length).join('|');
// Quita tildes sin cambiar el largo, para que las posiciones coincidan con el original
const plano=s=>s.replace(/[\u00c0-\u024f]/g,c=>c.normalize('NFD')[0]);
const bajo=s=>plano(s).toLowerCase();
const p2=n=>String(n).padStart(2,'0');

const NOMBRES=[];
for(const c of CIUDADES)NOMBRES.push([bajo(c),c]);
for(const [c,as] of Object.entries(ALIAS))for(const a of as)NOMBRES.push([a,c]);
NOMBRES.sort((a,b)=>b[0].length-a[0].length);

// Ciudades y códigos de aeropuerto en orden de aparición
function lugares(txt){
  const orig=plano(txt);let t=orig.toLowerCase();const hits=[];
  for(const [n,c] of NOMBRES){
    const re=new RegExp('(^|[^a-z])('+n.replace(/ /g,'\\s+')+')(?![a-z])','g');
    t=t.replace(re,(m,pre,x,i)=>{hits.push({i:i+pre.length,c});return pre+'#'.repeat(x.length)});
  }
  for(const m of orig.matchAll(/\b[A-Z]{3}\b/g))if(IATA[m[0]])hits.push({i:m.index,c:IATA[m[0]],iata:true});
  return hits.sort((a,b)=>a.i-b.i);
}
const par=hs=>{const a=hs[0],b=a&&hs.find(x=>x.c!==a.c);return b?[a.c,b.c]:null};

function ruta(txt){
  const lines=txt.split('\n');
  // 1) "Origen: X" / "Destino: Y" en la misma línea
  const eti=re=>{for(const l of lines){const m=bajo(l).match(re);if(!m)continue;
    const resto=l.slice(m.index+m[0].length),corte=bajo(resto).search(/\b(origen|destino|desde|hasta|llegada|salida|fecha|hora)\b/);
    const v=(corte>=0?resto.slice(0,corte):resto).trim(),k=lugares(v)[0];
    if(k)return k.c;
    const libre=v.replace(/[\d$].*$/,'').replace(/[^\p{L}\s.'-]/gu,'').trim();
    if(m[0].includes(':')&&/^\p{Lu}\p{L}{2,}/u.test(libre)&&libre.length<=40)return libre}return null};
  const o=eti(/\b(origen|desde|from)\b\s*:?/),d=eti(/\b(destino|hasta|to)\b\s*:?/);
  if(o&&d&&o!==d)return [o,d];
  // 2) dos aeropuertos, 3) dos ciudades en la misma línea, 4) las dos primeras que aparezcan
  const hs=lugares(txt);
  let r=par(hs.filter(x=>x.iata));
  if(!r)for(const l of lines){r=par(lugares(l));if(r)break}
  r=r||par(hs);
  if(r)return r;
  const una=hs[0]&&hs[0].c;
  // con una sola ciudad y sin etiqueta no se sabe si es origen o destino: mejor no adivinar
  return [o||(d&&una!==d?una:null)||null,d||(o&&una!==o?una:null)||null];
}

function fechas(txt,ref){
  const t=bajo(txt),out=[];
  const add=(i,d,m,y)=>{d=+d;m=+m;if(!(d>=1&&d<=31&&m>=1&&m<=12))return;
    if(y)y=+y<100?2000+ +y:+y;
    else{ // sin año: el más cercano a la fecha del viaje
      const r=new Date(ref+'T12:00:00');
      y=[-1,0,1].map(k=>r.getFullYear()+k).sort((a,b)=>Math.abs(new Date(a,m-1,d)-r)-Math.abs(new Date(b,m-1,d)-r))[0]}
    if(y<2020||y>2100||new Date(y,m-1,d).getDate()!==d)return;
    const antes=t.slice(Math.max(0,i-28),i).split('\n').pop();
    out.push({i,f:`${y}-${p2(m)}-${p2(d)}`,mal:/(disponible|check.?in|emision|emitido|compra|vence|vencimiento|nacimiento|hasta)[^\d]*$/.test(antes),bien:/(fecha|salida|ida|viaje|partida)[^\d]*$/.test(antes)})};
  for(const m of t.matchAll(/(^|[^\d])(20\d\d)-(\d\d)-(\d\d)(?!\d)/g))add(m.index,m[4],m[3],m[2]);
  for(const m of t.matchAll(/(^|[^\d\/.,:-])(\d{1,2})[\/.-](\d{2})[\/.-](20\d\d|\d\d)(?!\d)/g))add(m.index,m[2],m[3],m[4]);
  for(const m of t.matchAll(/(^|[^\d\/.,:-])(\d{1,2})\/(\d{2})(?![\d\/])/g))add(m.index,m[2],m[3]);
  for(const m of t.matchAll(new RegExp(`(^|[^\\d:.,/])(\\d{1,2})[ \\t.\\-/]*(?:de[ \\t]+)?(${meses})\\b\\.?(?:[ \\t,\\-/]*(?:de[l]?[ \\t]+)?['’]?(20\\d\\d|\\d\\d)(?![\\d:.,]*\\d|[ \\t]*(?:hs?|:)))?`,'g')))add(m.index,m[2],MES[m[3]],m[4]);
  for(const m of t.matchAll(new RegExp(`\\b(${meses})\\.?[ \\t]+(\\d{1,2}),?[ \\t]+(20\\d\\d)`,'g')))add(m.index,m[2],MES[m[1]],m[3]);
  out.sort((a,b)=>a.i-b.i);
  const ok=out.filter(x=>!x.mal);
  const el=ok.find(x=>x.bien)||ok[0]||null;
  return {fecha:el&&el.f,otras:[...new Set(ok.map(x=>x.f))].filter(f=>el&&f!==el.f)};
}

function horas(txt){
  let t=bajo(txt);const lines=t.split('\n');
  const todas=s=>[...s.matchAll(/(^|[^\d:])([01]?\d|2[0-3])(?::([0-5]\d)|\.([0-5]\d)(?=[ \t]*hs?\b))(?!\d)(?:[ \t]*([ap])\.?[ \t]?m\b)?/g)]
    .filter(m=>!/(duracion|demora)[^\d]*$/.test(s.slice(Math.max(0,m.index-20),m.index+1)))
    .map(m=>{let h=+m[2];if(m[5]==='p'&&h<12)h+=12;if(m[5]==='a'&&h===12)h=0;return p2(h)+':'+(m[3]||m[4])});
  // la hora de la barra de estado del teléfono no es del pasaje
  const i0=lines.findIndex(l=>l.trim());
  if(i0>=0&&/^\s*\d{1,2}:\d\d\b/.test(lines[i0])&&!lugares(txt.split('\n')[i0]).length&&todas(lines[i0]).length===1&&(/%|lte|[45]g|wifi/.test(lines[i0])||todas(t).length>=3))t=lines.filter((_,i)=>i!==i0).join('\n');
  const eti=re=>{const m=t.match(re);return m?todas(t.slice(m.index+m[0].length,m.index+m[0].length+30))[0]:null};
  const hs=todas(t);
  const sale=eti(/\b(hora de salida|salida|sale|partida|embarque)\b/)||hs[0]||null;
  const llega=eti(/\b(hora de llegada|llegada|llega|arribo)\b/)||hs[hs.indexOf(sale)+1]||null;
  return {sale,llega:llega!==sale?llega:null};
}

function numero(s){
  s=s.replace(/[.,]$/,'');
  if(/^\d{1,3}([.,]\d{3})+\d{2}$/.test(s))s=s.slice(0,-2); // centavos en chiquito pegados: 95.00000
  const m=s.match(/^(.*)[.,](\d{1,2})$/);
  return m?+(m[1].replace(/[.,]/g,'')+'.'+m[2]):+s.replace(/[.,]/g,'');
}
function precio(txt){
  const M={'us$':'USD','u$s':'USD','u$d':'USD',usd:'USD','r$':'BRL',brl:'BRL','€':'EUR',eur:'EUR',ars:'ARS',clp:'CLP',uyu:'UYU',pyg:'PYG',bob:'BOB',pen:'PEN',cop:'COP','$':'ARS'};
  const k='us\\$|u\\$s|u\\$d|r\\$|usd|brl|eur|ars|clp|uyu|pyg|bob|pen|cop|€|\\$';
  const lines=bajo(txt).split('\n');const ps=[];
  lines.forEach((l,i)=>{
    const add=(mon,n)=>{const v=numero(n);if(v>0)ps.push({v,mon:M[mon],
      total:/(^|[^b])total\b/.test(l)||(/(^|[^b])total\b[^\d]*$/.test(lines[i-1]||'')),
      mal:/cuota|impuesto|tasa|cargo|descuento|ahorr|subtotal|equipaje|asiento/.test(l),pp:/por (persona|adulto|pasajero)|c\/u/.test(l+' '+(lines[i+1]||''))})};
    for(const m of l.matchAll(new RegExp(`(${k})[ \\t]*(?:\\$[ \\t]*)?(\\d[\\d.,]*)`,'g')))add(m[1],m[2]);
    for(const m of l.matchAll(/(\d[\d.,]*)[ \t]*(usd|eur|ars|brl|€)(?![a-z])(?![ \t]*\d)/g))add(m[2],m[1]);
  });
  const ok=ps.filter(p=>!p.mal);
  return ok.filter(p=>p.total).pop()||ok.sort((a,b)=>b.v-a.v)[0]||null;
}

function interpretar(txt,ref){
  txt=txt.replace(/\r/g,'').replace(/[–—]/g,'-');
  const t=bajo(txt);let emp=EMPRESAS.find(e=>t.includes(e[0])),vuelo=null;
  for(const e of EMPRESAS){if(!e[3])continue;
    const m=txt.match(new RegExp(`\\b(${e[3]})[ -]?(\\d{3,4})\\b`));
    if(m){vuelo=m[1]+m[2];if(!emp||emp[2]!=='avion')emp=e;break}}
  if(!vuelo){const m=txt.match(/\b[Vv]uelo\s*:?\s*(?:N[°º.]*\s*)?([A-Z][A-Z0-9]\s?\d{3,4})\b/);if(m)vuelo=m[1].replace(/\s/,'')}
  // sin el nombre de la empresa, para que "Vía Bariloche" no cuente como destino
  let limpio=txt;if(emp){const i=t.indexOf(emp[0]);if(i>=0)limpio=t.split(emp[0]).length>1?quitar(txt,emp[0]):txt}
  const [origen,destino]=ruta(limpio),{fecha,otras}=fechas(txt,ref),{sale,llega}=horas(txt),pr=precio(txt);
  let tipo=emp&&emp[2];
  if(!tipo)tipo=vuelo||/\b(vuelo|aeropuerto|aerolinea|boarding|flight)\b/.test(t)?'avion':/\b(butaca|semi ?cama|cama ejecutivo|micro|omnibus|terminal|plataforma|bus)\b/.test(t)?'bus':/\b(ferry|buque)\b/.test(t)?'barco':/\btren\b/.test(t)?'tren':null;
  const serv=t.match(/\b(cama ejecutivo|cama suite|semi ?cama|coche cama)\b/);
  const notas=[vuelo&&'Vuelo '+vuelo,serv&&serv[0],llega&&'llega '+llega].filter(Boolean).join(' · ');
  return {tipo,origen,destino,fecha,hora:sale,empresa:emp?emp[1]:null,precio:pr&&pr.v,moneda:pr&&pr.mon,porPersona:pr?pr.pp?true:pr.total?false:null:null,notas,otras};
}
function quitar(txt,aguja){let t=bajo(txt),i;while((i=t.indexOf(aguja))>=0){txt=txt.slice(0,i)+' '.repeat(aguja.length)+txt.slice(i+aguja.length);t=bajo(txt)}return txt}

// Agranda solo si es chica (agrandar de más empeora la lectura), pasa a grises e invierte si la captura es de modo oscuro
async function preparar(file,ancho){
  const u=URL.createObjectURL(file);
  try{
    const im=new Image();im.src=u;await im.decode();
    const k=Math.min(3,Math.max(1,ancho/im.naturalWidth),Math.sqrt(12e6/(im.naturalWidth*im.naturalHeight)));
    const c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
    const x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
    const d=x.getImageData(0,0,c.width,c.height),a=d.data;let s=0;
    for(let i=0;i<a.length;i+=4){const g=a[i]*.3+a[i+1]*.59+a[i+2]*.11;a[i]=a[i+1]=a[i+2]=g;s+=g}
    if(s/(a.length/4)<110)for(let i=0;i<a.length;i+=4)a[i]=a[i+1]=a[i+2]=255-a[i];
    x.putImageData(d,0,0);return c;
  }finally{URL.revokeObjectURL(u)}
}
let lib=null;
const cargar=()=>lib||(lib=new Promise((ok,mal)=>{const s=document.createElement('script');s.src='https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=ok;s.onerror=()=>{lib=null;s.remove();mal(new Error('red'))};document.head.append(s)}));
// Devuelve los datos del tramo; si falta algo clave hace una segunda lectura y completa los huecos
async function leer(file,ref,avance){
  const img=await preparar(file,1200);await cargar();
  const w=await Tesseract.createWorker('spa',1,{logger:m=>m.status==='recognizing text'&&avance&&avance(Math.round(m.progress*100))});
  try{
    const r=interpretar((await w.recognize(img)).data.text,ref);
    if(!r.origen||!r.destino||!r.fecha||!r.hora){
      await w.setParameters({tessedit_pageseg_mode:'11'}); // texto suelto, sin orden de párrafos
      const r2=interpretar((await w.recognize(await preparar(file,2000))).data.text,ref);
      if(!r.origen||!r.destino){if(r2.origen&&r2.destino){r.origen=r2.origen;r.destino=r2.destino}}
      if(r.precio==null){r.precio=r2.precio;r.moneda=r2.moneda;r.porPersona=r2.porPersona}
      for(const k of ['tipo','origen','destino','fecha','hora','empresa','notas'])r[k]=r[k]||r2[k];
      r.otras=r.otras.filter(f=>f!==r.fecha);
    }
    return r;
  }finally{await w.terminate()}
}
return {leer,interpretar};
})();

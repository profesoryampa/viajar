/* Cómo llegar al aeropuerto o terminal: distancia, tiempo, hora de salida y costo estimado de Uber.
   Y cuándo abre el check-in. Usa Nominatim (ubicaciones) y OSRM (rutas), gratuitos y sin clave. */
const Traslados=(()=>{
// Ubicaciones verificadas en OpenStreetMap. Lo que no está acá se busca cerca del centro de la ciudad.
const EST={
'salta':{avion:['Aeropuerto de Salta',-24.8595,-65.4881]},
'mendoza':{avion:['Aeropuerto El Plumerillo',-32.8311,-68.7946],bus:['Terminal de Ómnibus de Mendoza',-32.8946,-68.8302]},
'santiago de chile':{avion:['Aeropuerto Arturo Merino Benítez',-33.3892,-70.79],bus:['Terminal Sur',-33.4542,-70.6881,'Santiago tiene varias terminales (Sur, Alameda, San Borja): confirmá la del pasaje.']},
'iquique':{avion:['Aeropuerto Diego Aracena',-20.547,-70.1865],bus:['Terminal Rodoviario de Iquique',-20.2082,-70.1505]},
'arica':{avion:['Aeropuerto Chacalluta',-18.3498,-70.3353],bus:['Terminal Rodoviario de Arica',-18.473,-70.305],busInt:['Terminal Internacional de Arica',-18.4736,-70.3043]},
'tacna':{avion:['Aeropuerto de Tacna',-18.0533,-70.2771],bus:['Terminal Terrestre Manuel Odría (nacional)',-18.0053,-70.2579],busInt:['Terminal Terrestre Manuel Odría (internacional)',-18.0042,-70.259]},
'arequipa':{avion:['Aeropuerto Rodríguez Ballón',-16.3423,-71.5689],bus:['Terrapuerto de Arequipa',-16.424,-71.5453]},
'lima':{avion:['Aeropuerto Jorge Chávez',-12.0194,-77.1194],bus:['Terminal Plaza Norte',-12.005,-77.0556,'En Lima muchas empresas salen de su propia terminal: confirmá la del pasaje.']},
};
const TIPO={avion:'Aeropuerto',bus:'Terminal de ómnibus',combi:'Terminal de ómnibus',tren:'Estación de tren',barco:'Puerto'};
// Tarifas orientativas [moneda, base, por km, por minuto], ajustadas a precios de referencia de 2026
const TARIFA={'argentina':['ARS',1800,900,100],'chile':['CLP',1000,750,100],'peru':['PEN',5,2.2,.6]},OTRA=['USD',1.2,.75,.1];
const GRANDES=['lima','santiago de chile','buenos aires','sao paulo','rio de janeiro','bogota','ciudad de mexico'];
const llano=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

// Un pedido por vez y espaciados, como piden estos servicios
let cola=Promise.resolve();
const pedir=u=>{const p=cola.then(async()=>{const c=new AbortController(),k=setTimeout(()=>c.abort(),9000);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(k)}});
  cola=p.catch(()=>{}).then(()=>new Promise(r=>setTimeout(r,1100)));return p};
const mem=()=>S.tras=S.tras||{lug:{},ruta:{}};

// Busca una dirección o lugar solo alrededor de la ciudad, para no caer en otra con el mismo nombre
async function lugar(txt,c){
  const k=llano(txt)+'@'+c.lat.toFixed(2)+','+c.lon.toFixed(2),m=mem().lug;if(k in m)return m[k];
  const q=t=>pedir(`https://nominatim.openstreetmap.org/search?format=json&limit=1&bounded=1&viewbox=${c.lon-.45},${c.lat+.45},${c.lon+.45},${c.lat-.45}&q=${encodeURIComponent(t)}`);
  const r=(await q(txt))[0];
  m[k]=r?{lat:+r.lat,lon:+r.lon}:null;save();return m[k];
}
// El punto confirmado en el mapa manda; si no hay, se busca el texto
const donde=(it,k,c)=>{const p=it[k+'Pos'];return p&&Lugares.cerca(p,c)?Promise.resolve({lat:p.lat,lon:p.lon}):lugar(it[k],c)};
async function camino(a,b){
  const k=[a.lat,a.lon,b.lat,b.lon].map(x=>x.toFixed(4)).join(','),m=mem().ruta;if(m[k])return m[k];
  const j=await pedir(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`),r=j.routes&&j.routes[0];
  if(!r)return null;m[k]={km:r.distance/1000,min:r.duration/60};save();return m[k];
}
const ciudad=async n=>{const g=await geocode(Pasaje.canon(n));return g&&{...g,p:llano(g.pais)}};
async function internacional(it){
  const a=await ciudad(it.origen);
  for(const n of [...(it.escalas||[]).map(e=>e.ciudad),it.destino]){const b=await ciudad(n);if(a&&b&&a.p!==b.p)return true}
  return false;
}
async function estacion(nombre,tipo,inter,c,propio){
  if(propio){const l=await lugar(propio,c);if(l)return {txt:propio,...l,conf:true}}
  const e=EST[Pasaje.canon(nombre)]||{},x=(tipo!=='avion'&&inter&&e.busInt)||e[tipo==='combi'?'bus':tipo];
  if(x)return {txt:x[0],lat:x[1],lon:x[2],nota:x[3]||'',malo:propio};
  const t=TIPO[tipo];if(!t)return null;
  for(const q of tipo==='bus'||tipo==='combi'?['terminal de omnibus','terminal de buses','terminal terrestre']:[t]){const l=await lugar(q,c);if(l)return {txt:`${t} de ${nombre}`,...l,malo:propio}}
  return null;
}
const redondo=(x,mon)=>{const p=mon==='ARS'||mon==='CLP'?500:mon==='USD'?1:1;return Math.max(p,Math.round(x/p)*p)};
const restar=(f,h,min)=>{const d=new Date(f+'T'+h+':00');d.setMinutes(d.getMinutes()-min);d.setMinutes(Math.floor(d.getMinutes()/5)*5);return d};
const ANT={avion:[120,180],bus:[30,60],combi:[15,30],tren:[30,60],barco:[60,90]};

// De dónde salen: lo confirmado en el tramo, el hospedaje, la estación donde llegaron (si están de paso) o el centro
async function calcular(t,it){
  const c=await ciudad(it.origen);if(!c)return null;
  const inter=await internacional(it),est=await estacion(it.origen,it.tipo,inter,c,it.lugarSale);if(!est)return null;
  let desde=null,falla='';
  if(it.partida){const l=await donde(it,'partida',c);if(l)desde={txt:it.partida,...l,conf:true};else falla=it.partida}
  const hs=!desde&&sorted(t.items).filter(x=>x.clase==='hospedaje'&&x.direccion&&misma(x.ciudad,it.origen)&&(!it.fecha||!x.fecha||x.fecha<=it.fecha)).pop(); // el último en esa ciudad antes de viajar
  if(hs){const l=await donde(hs,'direccion',c);if(l)desde={txt:'Hospedaje: '+hs.direccion,...l,conf:true};else falla=falla||hs.direccion}
  const ant=!desde&&t.items.find(x=>x.sinHosp&&x.clase==='tramo'&&x!==it&&misma(x.destino,it.origen)&&sigue(t,x)===it);
  if(ant){const e=await estacion(it.origen,ant.tipo,await internacional(ant),c);if(e)desde={...e,conf:true,paso:ant}}
  if(!desde)desde={txt:`Zona céntrica de ${it.origen}`,lat:c.lat,lon:c.lon,conf:false};
  const r=await camino(desde,est);if(!r||r.km>120)return null;
  const min=Math.max(3,Math.round(r.min*(GRANDES.includes(Pasaje.canon(it.origen))?1.7:1.35))),[mon,b,k,m]=TARIFA[c.p]||OTRA,p=b+k*r.km+m*min;
  const antic=(ANT[it.tipo]||[30,60])[inter?1:0],sal=it.fecha&&it.hora?restar(it.fecha,it.hora,antic+min):null;
  return {desde,est,falla,km:r.km,min,inter,antic,salir:sal,mon,costo:redondo(p,mon),cmin:redondo(p*.75,mon),cmax:redondo(p*1.35,mon),pegado:r.km<.6};
}

// Desde donde llegan hasta el alojamiento (o el centro, si no hay dirección): minutos con la salida del avión o micro incluida
const SALIR={avion:[30,60],bus:[10,10],combi:[5,5],tren:[10,20],barco:[20,40]};
async function alHospedaje(it,hs){
  const c=await ciudad(it.destino);if(!c)return null;
  const inter=await internacional(it),est=await estacion(it.destino,it.tipo,inter,c);if(!est)return null;
  const l=hs.direccion?await donde(hs,'direccion',c):null,r=await camino(est,l||c);if(!r||r.km>120)return null;
  const min=Math.max(3,Math.round(r.min*(GRANDES.includes(Pasaje.canon(it.destino))?1.7:1.35))),baja=(SALIR[it.tipo]||[15,15])[inter?1:0];
  return {min,baja,est:est.txt,centro:!l};
}

/* ---- Check-in ---- */
const AERO=[[/jetsmart|\b(JA|WJ|JZ) ?\d{3,4}\b/i,'JetSMART',72],[/latam|\b(LA|JJ|LP) ?\d{3,4}\b/i,'LATAM',48],[/aerol[ií]neas argentinas|\bAR ?\d{4}\b/i,'Aerolíneas Argentinas',24]];
// «ahora» es la hora de reloj en la ciudad de salida, para comparar con los horarios del pasaje
function checkin(it,ahora=ahoraEn(it.origen)){
  if(it.tipo!=='avion'||it.clase!=='tramo'||!it.fecha)return null;
  const vuelo=new Date(it.fecha+'T'+(it.hora||'12:00')+':00');if(vuelo<ahora)return null;
  const tx=(it.notas||'')+' '+it.opciones.map(o=>o.proveedor).join(' '),a=AERO.find(x=>x[0].test(tx));
  let abre,fuente;
  if(it.checkin){abre=new Date(it.checkin+'T00:00:00');fuente='según tu reserva'}
  else{abre=new Date(vuelo-(a?a[2]:48)*36e5);fuente=a?`${a[1]}: ${a[2]} h antes`:'suele abrir 48 h antes; confirmalo con la aerolínea'}
  return {abre,vuelo,fuente,soloDia:!!it.checkin,emp:a?a[1]:'',abierto:ahora>=abre,hecho:!!it.checkinHecho,dias:Math.round((new Date(abre).setHours(12,0,0,0)-new Date(ahora).setHours(12,0,0,0))/864e5)};
}
return {calcular,alHospedaje,checkin,internacional,lugar,donde,pedir,EST,ANT};
})();

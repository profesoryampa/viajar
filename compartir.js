/* Viajar juntos: el mismo viaje en varios dispositivos, en vivo.
   - El viaje se cifra en el teléfono (AES-GCM) con una clave que viaja solo en el enlace de invitación: el servidor guarda texto ilegible.
   - Cada dispositivo trabaja sobre su copia, así funciona sin internet, y al volver la conexión se combinan los cambios de todos. */
const NUBE=''; // dirección de la base (Firebase Realtime Database). Vacía = función apagada
const LOCAL_DEV=['localhost','127.0.0.1'].includes(location.hostname);
const nubeUrl=()=>(LOCAL_DEV&&S.nube)||NUBE;

/* ---- Combinar cambios: base = última versión en común ---- */
const jj=x=>JSON.stringify(x===undefined?null:x);
const conId=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==='object'&&x.id);
function combinar(b,l,r){
  if(jj(l)===jj(r)||jj(r)===jj(b))return l;if(jj(l)===jj(b))return r;
  if(conId(l)&&conId(r)&&(l.length||r.length)){
    const B=new Map((conId(b)?b:[]).map(x=>[x.id,x])),L=new Map(l.map(x=>[x.id,x])),R=new Map(r.map(x=>[x.id,x])),orden=a=>a.map(x=>x.id).filter(i=>L.has(i)&&R.has(i)&&B.has(i)).join();
    const uno=i=>{const x=L.get(i),y=R.get(i),z=B.get(i);if(x&&y)return combinar(z,x,y);if(x)return z&&jj(x)===jj(z)?null:x;return z?null:y}; // lo borrado de un lado se borra, salvo que del otro lo hayan cambiado
    const [p,s]=orden(l)===orden(conId(b)?b:[])?[r,l]:[l,r];
    return [...new Set([...p,...s].map(x=>x.id))].map(uno).filter(Boolean);
  }
  const ob=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(ob(l)&&ob(r)){const o={};for(const k of new Set([...Object.keys(r),...Object.keys(l)])){const v=combinar(ob(b)?b[k]:undefined,l[k],r[k]);if(v!==undefined)o[k]=v}return o}
  return l; // los dos cambiaron el mismo dato: queda el de quien sincroniza último
}
// Copia los datos nuevos sobre los objetos existentes, para no romper un formulario abierto
function volcar(dst,src){
  for(const k of Object.keys(dst))if(!(k in src))delete dst[k];
  for(const k of Object.keys(src)){const a=dst[k],b=src[k];
    if(conId(a)&&conId(b)){const m=new Map(a.map(x=>[x.id,x]));dst[k]=b.map(x=>{const y=m.get(x.id);if(!y)return x;volcar(y,x);return y})}
    else if(jj(a)!==jj(b))dst[k]=b}
}
// Lo que es de cada dispositivo no se comparte
const paraNube=t=>{const x=JSON.parse(JSON.stringify(t));delete x.ultPago;x.items.forEach(i=>delete i.conDoc);return x};
function sinRepetidos(t){ // si dos personas cambian el recorrido a la vez pueden crear el mismo tramo vacío
  const v=new Set();t.items=t.items.filter(i=>{if(!i.auto||cargado(i))return true;const k=[i.clase,i.par,sinT(i.origen),sinT(i.destino),sinT(i.ciudad)].join('|');if(v.has(k)||t.items.some(o=>o!==i&&o.par&&o.par===i.par&&o.clase===i.clase&&cargado(o)))return false;v.add(k);return true});
}

/* ---- Cifrado ---- */
const b64=u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)},unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const nuevoCodigo=()=>b64(crypto.getRandomValues(new Uint8Array(24))).replace(/\+/g,'-').replace(/\//g,'_');
const idDe=async c=>[...await hash('id:'+c)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32);
const claveDe=async c=>crypto.subtle.importKey('raw',await hash('clave:'+c),'AES-GCM',false,['encrypt','decrypt']);
async function cifrar(c,o){const iv=crypto.getRandomValues(new Uint8Array(12)),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await claveDe(c),new TextEncoder().encode(JSON.stringify(o))));return b64(iv)+'.'+b64(d)}
async function descifrar(c,s){const [i,d]=s.split('.');return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(i)},await claveDe(c),unb64(d))))}

const Nube=(()=>{
const est={},oyentes={},curso={};let reloj=0;
const comp=id=>(S.comp||{})[id];
async function pedir(cod,op={}){
  const a=new AbortController(),k=setTimeout(()=>a.abort(),15000);
  try{return await fetch(`${nubeUrl()}/viajes/${await idDe(cod)}.json`,{cache:'no-store',signal:a.signal,...op})}finally{clearTimeout(k)}
}
async function traer(cod){const r=await pedir(cod);if(!r.ok)throw new Error('lectura '+r.status);const j=await r.json();return j?{v:j.v,t:await descifrar(cod,j.d)}:null}
const pinta=id=>{const e=document.querySelector('#nubeEst');if(e&&V.tripId===id)e.textContent=texto(id)};
const texto=id=>({ok:'👥 Compartido, al día',va:'👥 Sincronizando…',off:'👥 Sin conexión: los cambios se envían después',mal:'👥 No pude sincronizar: reintento en un momento'})[est[id]||'va'];
const cambio=id=>{const t=S.trips.find(x=>x.id===id),c=comp(id);return t&&c&&jj(paraNube(t))!==c.base};
async function sincronizar(id){
  if(!nubeUrl()||!comp(id))return;if(curso[id]){curso[id]=2;return}curso[id]=1;est[id]='va';pinta(id);let llego=false;
  try{
    for(let n=0;n<6;n++){
      const c=comp(id);if(!c)break;const rem=await traer(c.code),t=S.trips.find(x=>x.id===id);if(!t||!comp(id))break;
      if(!rem&&c.v>0){delete S.comp[id];cerrar(id);save();render();globo('El viaje dejó de compartirse. Tu copia queda en este dispositivo.');break}
      if(rem&&rem.v!==c.v){
        const loc=paraNube(t),m=combinar(JSON.parse(c.base||'null'),loc,rem.t);
        if(jj(m)!==jj(loc)){const con=new Set(t.items.filter(i=>i.conDoc).map(i=>i.id)),up=t.ultPago;volcar(t,m);if(up)t.ultPago=up;t.items.forEach(i=>{if(con.has(i.id))i.conDoc=true});sinRepetidos(t);llego=true}
        c.v=rem.v;c.base=jj(rem.t);save();
      }
      const env=paraNube(t),js=jj(env);
      if(rem&&js===c.base){est[id]='ok';break}
      const v=(rem?rem.v:0)+1,r=await pedir(c.code,{method:'PUT',body:JSON.stringify({v,d:await cifrar(c.code,env)})});
      if(r.ok){c.v=v;c.base=js;save();est[id]='ok';break}
      if(r.status!==401&&r.status!==403&&r.status!==412)throw new Error('escritura '+r.status);
      est[id]='mal';await new Promise(x=>setTimeout(x,200+Math.random()*600)); // otro escribió antes: se vuelve a combinar
    }
  }catch{est[id]=navigator.onLine?'mal':'off'}
  const otra=curso[id]===2||(est[id]==='ok'&&cambio(id));curso[id]=0;
  if(llego){revMemo=null;if(!$('#dlg').open&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||''))render();else pendRender=true;globo('🔄 Hay cambios nuevos en el viaje.')}
  pinta(id);if(otra)setTimeout(()=>sincronizar(id),300);else if(est[id]==='mal')setTimeout(()=>{if(est[id]==='mal')sincronizar(id)},20000);
}
let pendRender=false;
async function escuchar(id){
  const c=comp(id);if(!c||oyentes[id]||!nubeUrl()||document.hidden)return;oyentes[id]=1;
  const es=new EventSource(`${nubeUrl()}/viajes/${await idDe(c.code)}/v.json`);if(!comp(id)||document.hidden){es.close();delete oyentes[id];return}
  oyentes[id]=es;es.addEventListener('put',e=>{let v=null;try{v=JSON.parse(e.data).data}catch{}const k=comp(id);if(k&&v!==k.v)sincronizar(id)});
  es.onerror=()=>{if(es.readyState===2&&oyentes[id]===es){delete oyentes[id];setTimeout(()=>escuchar(id),15000)}};
}
function cerrar(id){const o=oyentes[id];if(o&&o.close)o.close();delete oyentes[id]}
const todos=()=>Object.keys(S.comp||{});
return {
  comp,texto,sincronizar,traer,
  aviso(){if(!nubeUrl()||!S.comp)return;clearTimeout(reloj);reloj=setTimeout(()=>todos().filter(cambio).forEach(sincronizar),1200)},
  arrancar(){
    if(!nubeUrl())return;const ir=()=>todos().forEach(id=>{sincronizar(id);escuchar(id)});ir();
    document.addEventListener('visibilitychange',()=>{if(document.hidden)todos().forEach(cerrar);else ir()});addEventListener('online',ir);addEventListener('offline',()=>todos().forEach(id=>{est[id]='off';pinta(id)}));
    const listo=()=>{if(pendRender&&!$('#dlg').open){pendRender=false;render()}};$('#dlg').addEventListener('close',listo);document.addEventListener('focusout',()=>setTimeout(()=>{if(!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||''))listo()},100));
  },
  async compartir(t){S.comp={...S.comp,[t.id]:{code:nuevoCodigo(),v:0,base:''}};save();await sincronizar(t.id);if(est[t.id]!=='ok'){delete S.comp[t.id];save();throw 0}escuchar(t.id)},
  async unir(code,rem,yo){
    const id=rem.t.id,mio=S.trips.find(x=>x.id===id);let t=mio;
    if(mio){ // ya tenía una copia: manda la compartida y se suman los gastos e ítems que solo estén acá
      const loc=paraNube(mio),b=JSON.parse(jj(loc)),R=k=>new Set(rem.t[k].map(x=>x.id));['items','gastos'].forEach(k=>{const s=R(k);b[k]=b[k].filter(x=>s.has(x.id))});loc.items=loc.items.filter(i=>R('items').has(i.id)||cargado(i));
      const con=new Set(mio.items.filter(i=>i.conDoc).map(i=>i.id));volcar(mio,combinar(b,loc,rem.t));mio.items.forEach(i=>{if(con.has(i.id))i.conDoc=true});sinRepetidos(mio);
    }else{t=JSON.parse(jj(rem.t));S.trips.push(t)}
    if(yo)t.ultPago=yo;S.comp={...S.comp,[id]:{code,v:rem.v,base:jj(rem.t)}};abrirViaje(id);save();render();sincronizar(id);escuchar(id);
  },
  async borrar(id){const c=comp(id);const r=await pedir(c.code,{method:'DELETE'});if(!r.ok)throw 0;this.salir(id)},
  salir(id){cerrar(id);if(S.comp)delete S.comp[id];save()},
};
})();

/* ---- Pantallas ---- */
const enlaceDe=id=>location.origin+location.pathname+'#unir='+Nube.comp(id).code;
function tabJuntos(t){
  const c=Nube.comp(t.id);
  if(!c)return `<div class="card hero"><div class="gran">Un solo viaje para todos</div><p>Cada persona lo abre en su celular o tablet y ve los mismos tramos, gastos y pendientes. Lo que uno cambia aparece en los demás en segundos.</p><button class="primary" data-a="compartir">👥 Compartir este viaje</button></div>
    <p class="small mute">El viaje se guarda cifrado en internet: solo lo puede leer quien tenga el enlace de invitación. Los archivos adjuntos no se comparten.</p>`;
  const e=enlaceDe(t.id),tx=`Sumate a nuestro viaje «${t.nombre}» en Viajar gasolero: ${e}`;
  return `<div class="colum"><div class="card"><div class="eti">Invitar</div><p>Mandales este enlace a quienes viajan:</p><input readonly value="${h(e)}" aria-label="Enlace de invitación" onclick="this.select()"><div class="row" style="margin-top:10px"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(tx)}">Enviar por WhatsApp ↗</a><button data-a="copiarEnlace">Copiar enlace</button></div>
      <p class="small mute">Quien tenga el enlace puede ver y cambiar todo el viaje: mandalo solo a quienes viajan. Si la app ya está instalada, ahí se entra desde Mis viajes → Unirme a un viaje, pegando el enlace.</p></div>
    <div class="card"><div class="eti">Estado</div><p>${Nube.texto(t.id)}</p><p class="small mute">Sin internet pueden seguir anotando: al volver la conexión se juntan los cambios. Si dos cambian el mismo dato a la vez, queda el último. Los pasajes en foto o PDF se guardan en cada dispositivo.</p>
      <button class="fila" data-a="salirNube"><span class="grow">Salir del viaje compartido<span class="small mute sub">Te quedás con una copia propia</span></span><span class="mute">›</span></button><button class="fila neg" data-a="borrarNube"><span class="grow">Dejar de compartir para todos<span class="small mute sub">Borra el viaje de internet; cada uno conserva su copia</span></span><span class="mute">›</span></button></div></div>`;
}
async function unirse(tx){
  const m=(tx||'').match(/unir=([\w-]{32})/)||(tx||'').trim().match(/^([\w-]{32})$/);if(!m){alert('Ese enlace de invitación no está completo.');return}
  const code=m[1];let r;try{r=await Nube.traer(code)}catch{alert('No pude abrir el viaje. Revisá la conexión y que el enlace esté completo.');return}
  if(!r){alert('Ese viaje ya no se comparte.');return}
  if(Nube.comp(r.t.id)&&Nube.comp(r.t.id).code===code){abrirViaje(r.t.id);save();render();return}
  openForm(`Unirme a «${r.t.nombre}»`,r.t.viajeros.length>1?[{k:'yo',l:'¿Quién sos? (para anotar tus gastos)',type:'select',opts:[['','Prefiero no decirlo'],...r.t.viajeros.map(v=>[v,v])]}]:[],{},o=>{return ()=>Nube.unir(code,r,o.yo)});
}
const A_NUBE={
  compartir(d,b){b.disabled=true;b.textContent='Compartiendo…';Nube.compartir(trip()).then(render).catch(()=>{render();alert('No pude compartirlo. Revisá la conexión y probá de nuevo.')});return false},
  copiarEnlace(){navigator.clipboard.writeText(enlaceDe(V.tripId)).then(()=>globo('✓ Enlace copiado.')).catch(()=>alert('No pude copiarlo: mantené apretado el enlace y elegí Copiar.'));return false},
  salirNube(){if(!confirm('¿Salir del viaje compartido? Tu copia deja de actualizarse.'))return false;Nube.salir(V.tripId)},
  borrarNube(){if(confirm('¿Dejar de compartir para todos? Se borra de internet y no se puede deshacer. Cada uno conserva su copia.'))Nube.borrar(V.tripId).then(render).catch(()=>alert('No pude borrarlo. Revisá la conexión.'));return false},
  unirme(){openForm('Unirme a un viaje',[{k:'e',l:'Pegá el enlace de invitación',req:1}],{},o=>()=>unirse(o.e));return false},
};

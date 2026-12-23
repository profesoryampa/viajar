/* Hora de cada país y revisor del viaje: conexiones imposibles o justas, noches sin cama y fechas que no cierran. */
const ZONAS={argentina:'America/Argentina/Buenos_Aires',chile:'America/Santiago',peru:'America/Lima',bolivia:'America/La_Paz',uruguay:'America/Montevideo',paraguay:'America/Asuncion',ecuador:'America/Guayaquil',colombia:'America/Bogota'};
const zonaDe=c=>{const g=c&&geoDe(c);return ZONAS[paisDe(c)]||(g&&g.tz)||null};
const relojes={};
function desfase(z,ms){ // minutos respecto de UTC en ese momento
  const f=relojes[z]||(relojes[z]=new Intl.DateTimeFormat('en-US',{timeZone:z,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}));
  const p=Object.fromEntries(f.formatToParts(ms).map(x=>[x.type,+x.value]));
  return Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-ms)/6e4);
}
// Momento real de una fecha y hora «de reloj» en una ciudad
function instante(fecha,hora,ciudad){
  const z=zonaDe(ciudad);if(!z)return new Date(fecha+'T'+hora+':00');
  const u=Date.parse(fecha+'T'+hora+':00Z');let r=u-desfase(z,u)*6e4;r=u-desfase(z,r)*6e4;return new Date(r);
}
const dos=n=>String(n).padStart(2,'0');
const aReal=(d,ciudad)=>instante(`${d.getFullYear()}-${dos(d.getMonth()+1)}-${dos(d.getDate())}`,`${dos(d.getHours())}:${dos(d.getMinutes())}`,ciudad);
const ahoraEn=c=>{const z=zonaDe(c),ya=new Date();return z?new Date(+ya+(desfase(z,+ya)+ya.getTimezoneOffset())*6e4):ya};
const icsZ=d=>d.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';

let revMemo=null; // se vacía en cada render
function revisar(t){
  if(revMemo&&revMemo.t===t)return revMemo.r;
  const r=[],vs=viajes(t).filter(x=>x.fecha),nom=x=>`${x.origen} → ${x.destino}`,add=(n,id,corto,tx,extra)=>r.push({n,id,corto,tx,...extra});
  const inter=x=>{const ps=[x.origen,...(x.escalas||[]).map(e=>e.ciudad),x.destino].map(paisDe).filter(Boolean);return new Set(ps).size>1};
  vs.forEach((a,i)=>{
    const la=llegada(a),b=vs[i+1];
    if(a.hora&&la.hora){const m=(cuandoLlega(a)-cuandoSale(a))/6e4,mx=a.tipo==='avion'?36:48;
      if(m<=0)add('rojo',a.id,'Llega antes de salir',`${nom(a)}: con esos horarios llegaría antes de salir. Revisá la fecha de llegada.`);
      else if(m>mx*60)add('ama',a.id,'Duración rara',`${nom(a)}: daría ${Math.round(m/60)} horas de viaje. Revisá la fecha de llegada.`)}
    if(!a.hora&&a.estado==='pagado')add('ama',a.id,'Pagado sin horario',`${nom(a)}: está pagado pero sin horario, así que no puedo controlar la conexión.`);
    const za=zonaDe(a.origen),zb=zonaDe(a.destino);
    if(za&&zb){const u=Date.parse(a.fecha+'T12:00Z'),d=desfase(zb,u)-desfase(za,u);if(d)add('info',a.id,'',`En ${a.destino} hay ${enHoras(Math.abs(d))} ${d<0?'menos':'más'} que en ${a.origen}: cambien la hora al llegar.`)}
    if(!b)return;
    if(!misma(a.destino,b.origen)){add('ama',b.id,'Falta un tramo',`Llegan a ${a.destino}, pero el viaje siguiente sale de ${b.origen}: falta cargar cómo van.`);return}
    const c=a.destino;
    if(b.fecha<la.fecha){add('rojo',b.id,'Sale antes de llegar',`${nom(b)} sale el ${fDate(b.fecha)}, pero recién llegan a ${c} el ${fDate(la.fecha)}.`);return}
    if(a.hora&&la.hora&&b.hora){
      const m=Math.round((cuandoSale(b)-cuandoLlega(a))/6e4),ant=(Traslados.ANT[b.tipo]||[30,60])[inter(b)?1:0],cambio=a.tipo!==b.tipo?40:0,nec=ant+cambio;
      if(m<0){add('rojo',b.id,'Sale antes de llegar',`${nom(b)} sale a las ${b.hora}, antes de que lleguen a ${c} (${la.hora}).`);return}
      if(m<nec)add(m<nec/2?'rojo':'ama',b.id,m<nec/2?'No llegan a la conexión':'Conexión justa',`En ${c} tienen ${enHoras(m)} entre un viaje y otro. Conviene un mínimo de ${enHoras(nec)}: ${enHoras(ant)} para presentarse${cambio?` y unos ${cambio} min para cambiar de estación`:''}.`);
      else if(inter(a)&&a.tipo!=='avion'&&m<360)add('ama',b.id,'Conexión con frontera',`${nom(a)} cruza una frontera y puede demorarse horas. Les quedan ${enHoras(m)} en ${c} antes de seguir: tengan un plan B.`);
    }
    // Noches sin cama
    const hs=t.items.filter(x=>x.clase==='hospedaje'&&misma(x.ciudad,c)&&x.fecha&&(x.fechaFin||x.fecha)>=la.fecha&&x.fecha<=b.fecha);let sin=[];
    for(let d=la.fecha,k=0;d<b.fecha&&k<90;d=addDays(d,1),k++)if(!hs.some(x=>x.fecha<=d&&(x.fechaFin||addDays(x.fecha,1))>d))sin.push(d);
    if(sin.length){const n=sin.length;add(n===1&&a.sinHosp?'ama':'rojo',a.id,'Noches sin cama',`${n} noche${n>1?'s':''} sin hospedaje en ${c}: ${n>1?`del ${fDate(sin[0])} al ${fDate(addDays(sin[n-1],1))}`:`la del ${fDate(sin[0])}`}.`,{hosp:{ciudad:c,fecha:sin[0],fechaFin:addDays(sin[n-1],1)}})}
    hs.forEach(x=>{if(x.fechaFin&&x.fechaFin>b.fecha)add('ama',x.id,'Fecha de salida',`El hospedaje en ${c} termina el ${fDate(x.fechaFin)}, pero se van el ${fDate(b.fecha)}.`);
      if(x.fecha<la.fecha&&x.fecha<addDays(la.fecha,-1))add('ama',x.id,'Fecha de entrada',`El hospedaje en ${c} empieza el ${fDate(x.fecha)}, pero llegan el ${fDate(la.fecha)}.`)});
  });
  const pr=vs[0],ul=vs[vs.length-1];
  if(pr&&t.desde&&pr.fecha<t.desde)add('ama','','',`El primer viaje es el ${fDate(pr.fecha)}, antes del inicio cargado (${fDate(t.desde)}).`,{fechas:true});
  if(ul&&t.hasta&&llegada(ul).fecha>t.hasta)add('ama','','',`Llegan de vuelta el ${fDate(llegada(ul).fecha)}, pero el viaje figura hasta el ${fDate(t.hasta)}.`,{fechas:true});
  const f=hoy(),sh=vs.filter(x=>!x.hora&&x.estado!=='pagado'&&x.fecha>=f).length;
  // lo que ya pasó no se avisa
  const fin=r.filter(x=>{const it=x.id&&t.items.find(i=>i.id===x.id);return !it||(it.fechaFin||it.fecha)>=f||(x.hosp&&x.hosp.fechaFin>f)});
  fin.sin=sh;revMemo={t,r:fin};return fin;
}
const revGraves=t=>revisar(t).filter(x=>x.n!=='info');
function bRevisor(t){
  const l=revGraves(t),a=l.filter(x=>x.n==='rojo').length,b=l.length-a;if(!l.length)return '';
  return `<div class="card aviso ${a?'mal':''}"><button class="fila" data-a="tab" data-id="revisor"><span class="ico">🔎</span><span class="grow"><b>${[a?`${a} problema${a>1?'s':''}`:'',b?`${b} cosa${b>1?'s':''} para mirar`:''].filter(Boolean).join(' y ')}</b><span class="small mute sub">${h(l[0].tx)}</span></span><span class="mute">›</span></button></div>`;
}
function tabRevisor(t){
  const l=revisar(t),g=(n,ic,ti)=>{const x=l.filter(y=>y.n===n);return x.length?`<div class="card aviso ${n==='rojo'?'mal':n==='info'?'inf':''}"><div class="eti">${ic} ${ti}</div>${x.map(y=>{const i=l.indexOf(y);return `<button class="fila" data-a="revIr" data-id="${i}"><span class="grow">${h(y.tx)}</span><span class="mute">${n==='info'?'':'Corregir '}›</span></button>`}).join('')}</div>`:''};
  const ok=!l.some(x=>x.n!=='info');
  return `${ok?`<div class="card hero"><div class="gran">✅ Todo encaja</div><div class="mute">No encontré problemas en lo que está cargado.</div></div>`:''}${g('rojo','🔴','No cierra')}${g('ama','🟡','Para mirar')}${g('info','🕑','Cambios de hora')}
    ${l.sin?`<p class="mute">Todavía hay ${l.sin} viaje${l.sin>1?'s':''} sin horario: ${l.sin>1?'sus conexiones se controlan':'su conexión se controla'} cuando ${l.sin>1?'los':'lo'} carguen.</p>`:''}
    <p class="small mute">Controla los horarios con la hora de cada país. No conoce demoras, paros ni cierres de frontera: confirmen el día anterior.</p>`;
}
const A_REV={
  revIr(d){const t=trip(),x=revisar(t)[+d.id];if(!x)return false;if(x.fechas){tripForm(t);return false}
    if(x.hosp){const p=t.ruta&&[...t.ruta.paradas].reverse().find(p=>misma(p.ciudad,x.hosp.ciudad));if(p&&!p.noches)nochesForm(t,p);else itemForm(t,'hospedaje',null,x.hosp);return false}
    return A.verItem({id:x.id})},
};

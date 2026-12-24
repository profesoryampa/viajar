/* Ingreso y salida de cada hospedaje: día y hora, según a qué hora llegan y a qué hora sale el viaje siguiente. */
const diaSem=f=>fDate(f,{weekday:'short',day:'numeric',month:'short'});
const masCerca=(l,f,k)=>l.filter(k).sort((a,b)=>Math.abs(nDias(f,k(a)))-Math.abs(nDias(f,k(b))))[0];
// El viaje con el que llegan y el que sigue: los más cercanos a las fechas del hospedaje
function hospViajes(t,hs){
  const tr=sorted(t.items).filter(x=>x.clase==='tramo'&&!URBANO.includes(x.tipo));
  return {a:masCerca(tr.filter(x=>misma(x.destino,hs.ciudad)&&llegada(x).fecha<=hs.fechaFin),hs.fecha,x=>llegada(x).fecha),
    s:masCerca(tr.filter(x=>misma(x.origen,hs.ciudad)&&x.fecha>=hs.fecha),hs.fechaFin,x=>x.fecha)};
}
const horaSale=x=>x.hora||(x.est?x.est.s:'');
// r: traslado ya calculado; sin él, se reserva un margen de 45 minutos hasta la terminal
function hospSalir(s,r){
  const hr=s&&horaSale(s);if(!hr)return null;if(r&&r.salir)return {d:r.salir,ok:true};
  const d=new Date(s.fecha+'T'+hr+':00');d.setMinutes(d.getMinutes()-(Traslados.ANT[s.tipo]||[30,60])[1]-45);return {d,ok:false};
}
const hm=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
const fIso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function hospHoras(t,hs,r){
  if(!hs.fecha||!hs.fechaFin)return '<div class="small neg">Faltan las fechas de ingreso y de salida.</div>';
  const {a,s}=hospViajes(t,hs),n=nDias(hs.fecha,hs.fechaFin),av=(tx,mal)=>`<div class="small ${mal?'neg':'mute'}">${tx}</div>`;
  let en='',sa='',bt='';
  if(a){const l=llegada(a),hl=l.hora||(a.est?a.est.l:''),q=`${hl}${l.hora?'':' (estimado)'}`;
    if(l.fecha!==hs.fecha)en=av(`Llegan el ${diaSem(l.fecha)}${hl?' a las '+q:''}: revisen la fecha de ingreso.`,1);
    else if(!hl)en=av('Cuando carguen el pasaje de llegada, les digo si llegan a tiempo.');
    else if(hl<'06:00')en=av(`Llegan de madrugada, a las ${q}: pregunten si conviene reservar desde la noche anterior.`,1);
    else if(hl<(hs.horaIn||'14:00'))en=av(`Llegan a la ciudad a las ${q}, antes del ingreso: pregunten si pueden entrar antes o dejar el equipaje.`);
    else en=av(`Llegan a la ciudad a las ${q}.${hl>='20:00'?' Avisen al alojamiento que llegan tarde.':''}`)}
  if(s){const tx=`${TIPOS[s.tipo].split(' ')[0]} a ${h(s.destino)}`,x=hospSalir(s,r),est=s.hora?'':' (estimado)';
    if(!x)sa=av(`Cuando carguen el horario del viaje a ${h(s.destino)}, les digo a qué hora salir.`);
    else{const f=fIso(x.d),hx=hm(x.d),v=`${tx} de las ${horaSale(s)}${est}`,lim=hs.horaOut||'10:00',apr=x.ok?'':' aproximadamente';
      if(f<hs.fechaFin){const k=nDias(f,hs.fechaFin);
        sa=av(`Se van antes: para el ${v} del ${diaSem(s.fecha)} salen el ${diaSem(f)} a las ${hx}${apr}. ${k>1?`Sobran ${k} noches`:'Sobra la última noche'}.`,1);
        if(f>hs.fecha&&!reservado(hs))bt=`<button data-a="hospFin" data-id="${hs.id}" data-f="${f}">Cambiar la salida al ${diaSem(f)}</button>`}
      else if(f>hs.fechaFin)sa=av(`El ${v} es el ${diaSem(s.fecha)}: ${nDias(hs.fechaFin,f)>1?`faltan ${nDias(hs.fechaFin,f)} noches`:'falta 1 noche'} de hospedaje.`,1);
      else if(hx<lim)sa=av(`<b>Dejen el alojamiento a las ${hx}${apr}</b>, antes del horario habitual: el ${v} no espera.${hx<'08:00'?' Avisen la noche anterior que salen temprano.':''}`);
      else if(hx<=(hs.horaOut||'12:00'))sa=av(`<b>Dejen el alojamiento a las ${hx}${apr}</b> para llegar al ${v}.`);
      else sa=av(`Para el ${v}, salgan hacia allá a las ${hx}${apr}. Pregunten si les guardan el equipaje después de dejar la habitación.`)}}
  return `<div class="inout"><div><div class="eti">Ingreso</div><b>${diaSem(hs.fecha)}</b><div>${hs.horaIn?`desde las ${hs.horaIn}`:'desde las 14 o 15 h <span class="mute small">(habitual)</span>'}</div>${en}</div>
    <div><div class="eti">Salida</div><b>${diaSem(hs.fechaFin)}</b><div>${hs.horaOut?`hasta las ${hs.horaOut}`:'entre las 10 y las 12 h <span class="mute small">(habitual)</span>'}</div>${sa}</div></div>
    <div class="row small"><span class="mute grow">${nochesTx(n)}${hs.horaIn&&hs.horaOut?'':' · confirmen los horarios con el alojamiento'}</span>${bt}${hs.horaIn&&hs.horaOut?'':`<button data-a="hospHora" data-id="${hs.id}">🕒 Poner los horarios</button>`}</div>`;
}
// Al abrir la tarjeta, afina la hora de salida con el traslado real hasta la terminal o el aeropuerto
async function loadHosp(t){
  for(const el of document.querySelectorAll('[data-hosp]')){
    const hs=t.items.find(x=>x.id===el.dataset.hosp),s=hs&&hs.fecha&&hs.fechaFin&&hospViajes(t,hs).s;if(!s||!horaSale(s))continue;
    try{const r=await Traslados.calcular(t,s.hora?s:{...s,hora:horaSale(s)});if(r&&r.salir&&el.isConnected)el.innerHTML=hospHoras(t,hs,r)}catch{}
  }
}
const A_HOSP={
  hospHora(d){const it=item(d.id);openForm('Horarios del alojamiento',[{k:'horaIn',l:'Ingreso desde las',type:'time',half:1},{k:'horaOut',l:'Salida hasta las',type:'time',half:1}],{horaIn:it.horaIn||'15:00',horaOut:it.horaOut||'10:00'},o=>{Object.assign(it,o)});return false},
  hospFin(d){const t=trip(),hs=item(d.id),a=hospViajes(t,hs).a,p=t.ruta&&a&&t.ruta.paradas.find(x=>x.id===a.par);guardarAntes(t);hs.fechaFin=d.f;
    if(p){p.noches=nDias(hs.fecha,d.f);p.fijo=true}avisoRev(`Salida de ${hs.ciudad}: ${diaSem(d.f)}.`)}
};

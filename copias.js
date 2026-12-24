/* Aviso para guardar una copia: los viajes viven solo en este navegador y se pueden perder si se borran sus datos. */
const COPIA_IGN=['est','hr','ord','par','pend','pagoEl']; // lo que la app recalcula sola no cuenta como cambio
const copiaFirma=()=>{const s=JSON.stringify(copiaDe(),(k,v)=>{
  if(COPIA_IGN.includes(k))return undefined;if(!v||typeof v!=='object'||Array.isArray(v))return v;
  const o={};for(const q of Object.keys(v).sort())o[q]=v[q];if(v.auto&&!cargado(v)){delete o.fecha;delete o.fechaFin} // fechas estimadas
  return o});let x=5381;for(let i=0;i<s.length;i++)x=(x*33^s.charCodeAt(i))>>>0;return x+'-'+s.length};
const copiaDe=()=>S.trips.filter(t=>!/\(ejemplo\)$/.test(t.nombre)&&(t.items.length||t.gastos.length)); // el ejemplo no hace falta guardarlo
const copiaHecha=()=>{S.copia={f:hoy(),h:copiaFirma()};delete S.copiaNo};
function avisoCopia(){
  if(!copiaDe().length||(S.copiaNo&&S.copiaNo>hoy()))return '';
  const c=S.copia;if(c&&(c.f===hoy()||c.h===copiaFirma()))return '';
  return `<div class="card aviso copia" role="status"><div><b>💾 ${c?'Hay cambios sin guardar en una copia':'Guarden una copia del viaje'}</b></div>
    <div class="small mute">${c?`La última es del ${fDate(c.f)}. `:''}El viaje está solo en este navegador: si se borran sus datos, se pierde. Guarden el archivo en Drive o mándenselo por correo.</div>
    <div class="row" style="margin-top:8px"><button class="primary" data-a="export">Guardar copia</button><button class="ghost" data-a="copiaLuego">Recordarme en 3 días</button></div></div>`;
}
const A_COPIA={copiaLuego(){S.copiaNo=addDays(hoy(),3)}};

import {diaChile} from "./dia.js";

export function edadPrecio(hoy:string,dia:string){
  const dias=(Date.parse(hoy)-Date.parse(dia))/86400000;
  return Number.isInteger(dias)&&dias>=0?dias:-1;
}
export function caida(actual:number,anterior:number){
  return anterior>0 && actual*100<=anterior*85;
}
const horaChile=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Santiago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function horario(inicio:number,turno:9|17=9){
  const hora=horaChile.format(inicio);
  const diferencia=Number(hora.slice(0,2))*60+Number(hora.slice(3))-turno*60;
  return {hora,diferencia,alerta:diferencia<0||diferencia>30};
}
type Ejecucion={event:string;created_at:string;display_title:string;conclusion:string|null;id:number};
export function turnosDelDia(dia:string,runs:Ejecucion[],ahora=new Date()){
  const delDia=runs.filter(r=>!r.display_title?.startsWith("Respaldo web ")&&diaChile(new Date(r.created_at))===dia);
  const programados=delDia.filter(r=>r.event==="schedule");
  // Las ejecuciones antiguas, sin hora en el título, pertenecen al único turno de la mañana.
  const turnos=([9,17] as const).map(turno=>{
    const prevista=dia<"2026-12-22"?(turno===9?"09:00":"17:00"):(turno===9?"09:07":"17:07");
    const run=programados.find(r=>/17:(?:00|07)$/.test(r.display_title)===(turno===17));
    if(!run){
      const previo=turno===17&&dia<"2026-12-17";
      const vencido=!previo&&(dia<diaChile(ahora)||(dia===diaChile(ahora)&&horario(+ahora,turno).diferencia>(prevista.endsWith(":07")?37:30)));
      return {prevista,estado:previo?"Aún no programada":vencido?"Sin ejecución":"Pendiente",alerta:vencido};
    }
    const reloj=horario(Date.parse(run.created_at),turno);
    if(run.display_title.endsWith(":07"))reloj.alerta=reloj.diferencia<7||reloj.diferencia>37;
    const estado=run.conclusion===null?"En curso":run.conclusion==="success"?"Completada":run.conclusion==="skipped"?"Omitida":"No completada";
    return {prevista,estado,hora:reloj.hora,desfase:reloj.alerta,run:run.id,
      alerta:reloj.alerta||!!(run.conclusion&&run.conclusion!=="success")};
  });
  return turnos;
}

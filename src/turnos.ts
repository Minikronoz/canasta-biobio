import {horario} from "./calidad.js";
import {diaChile} from "./dia.js";
import type {Db} from "mongodb";

// Los últimos pasillos tienen prioridad cuando comparten una ficha.
export const plan:Record<string,string[]>={
  jumbo:"snacks bebe higiene hogar huevos mantequillas helados postres hamburguesas apanados pulpas cultivadas manjar comidas churrascos vegetales hielo parrilleros encurtidos yoghurt frutas panaderia mascotas despensa lacteos carnes bebidas limpieza congelados quesos cecinas".split(" "),
  unimarc:"vegetales snacks higiene bebe hogar preparados frutas panaderia mascotas despensa lacteos carnes bebidas limpieza congelados quesos cecinas".split(" "),
  santaisabel:"snacks higiene bebe hogar preparados huevos mantequillas helados postres hamburguesas apanados pulpas cultivadas manjar comidas churrascos vegetales hielo parrilleros encurtidos yoghurt frutas panaderia mascotas despensa lacteos carnes bebidas limpieza congelados quesos cecinas".split(" "),
  acuenta:"snacks desayuno bebe belleza hogar huevos postres preparados despensa bebidas botilleria limpieza congelados carnes lacteos yoghurt quesos cecinas frutas panaderia mascotas higiene".split(" "),
  alvi:"snacks bebe hogar refrigerados lacteos yoghurt quesos cecinas despensa bebidas botilleria limpieza congelados carnes frutas panaderia mascotas higiene".split(" ")
};
export type Marca={_id:string;dia:string;turno:number;tienda:string;categoria:string;run:number;fin:Date;total:number;respaldo:boolean};
export const registros=(db:Db)=>db.collection<Marca>("cargas_verificadas");
export function ventana(cron:string,ahora:Date){
  const turno=cron==="7 9 * * *"||cron==="0 9 * * *"||cron==="46 9 * * *"||cron==="16 11 * * *"?9:
    cron==="7 17 * * *"||cron==="0 17 * * *"||cron==="46 17 * * *"||cron==="16 19 * * *"?17:null;
  if(!turno)throw Error("Horario desconocido");
  const respaldo=!/^(0|7) /.test(cron);
  const {diferencia}=horario(+ahora,turno);
  if(diferencia<(respaldo?46:cron.startsWith("7 ")?7:0)||diferencia>=(turno===9?480:420))return null;
  return {dia:diaChile(ahora),turno,respaldo};
}
export function pendientes(tienda:string,marcas:Marca[],dia:string,turno:number){
  const hechas=new Set(marcas.filter(m=>m.tienda===tienda&&m.dia===dia&&m.turno===turno).map(m=>m.categoria));
  return plan[tienda]!.filter(c=>!hechas.has(c));
}
export function control(cadena:string,fechas:Date[]){
  const cron=process.env["CRON_PRECIOS"];
  if(!cron)return;
  const ahora=new Date(),v=ventana(cron,ahora),tienda=cadena.replace("-",""),categoria=process.env["PASILLO_WEB"]??"";
  const run=Number(process.env["GITHUB_RUN_ID"]);
  if(!v||v.dia!==process.env["DIA_CARGA"]||!plan[tienda]?.includes(categoria)||!Number.isSafeInteger(run)||run<=0||
     !fechas.length||fechas.some(f=>diaChile(f)!==v.dia))throw Error("Carga fuera de turno o categoría incorrecta");
  return {...v,tienda,categoria,run,_id:[v.dia,v.turno,tienda,categoria].join("/")};
}

export function estadoCargas(dia:string,marcas:Marca[],ahora=new Date()){
  return ([9,17] as const).map(turno=>{
    const hechas=marcas.filter(m=>m.turno===turno&&m.dia===dia);
    const faltan=Object.keys(plan).flatMap(t=>pendientes(t,hechas,dia,turno).map(c=>t+"/"+c));
    const minutos=dia<diaChile(ahora)?1440:horario(+ahora,turno).diferencia;
    const recuperadas=hechas.filter(m=>m.respaldo);
    return {turno,faltan,verificadas:hechas.length,recuperadas:recuperadas.length,
      respaldo:recuperadas.at(-1)?.run,vencido:minutos>45};
  });
}

import type {Db} from "mongodb";
import {diaChile} from "./dia.js";
import {diasAntes} from "./detector.js";
import type {FichaBar} from "./bar.js";

export const fuentesBar={
  kamadi:{nombre:"Kamadi",host:"www.kamadi.cl",min:30},
  surfista:{nombre:"El Surfista",host:"www.botilleriaelsurfista.cl",min:15},
  liquidos:{nombre:"Líquidos · Rengo 769, Concepción",host:"www.liquidos.cl",min:120}
};
export type Fuente=keyof typeof fuentesBar;
export const idsBar=Object.keys(fuentesBar) as Fuente[];
type Fila=Pick<FichaBar,"nombre"|"tipo"|"precio"|"url"|"observadoEn">;
type Lote={_id:string;fuente:Fuente;dia:string;turno:number;sucursal:string|null;captura:Date;filas:Fila[]};
export const coleccionBar=(db:Db)=>db.collection<Lote>("bar_diario");
export function validarBar(id:Fuente,dia:string,entrada:Fila[],anterior=0){
  const {host,min}=fuentesBar[id];
  const unicos=new Map<string,Fila>();
  for(const {nombre,tipo,precio,url,observadoEn} of entrada){
    if(typeof nombre!=="string"||!nombre.trim()||nombre.length>1400||typeof tipo!=="string"||!tipo.trim()||
       !Number.isSafeInteger(precio)||precio<100||precio>5000000||observadoEn!==dia||
       typeof url!=="string"||new URL(url).origin!=="https://"+host)throw Error("Ficha inválida en "+id);
    const clave=(tipo+"|"+nombre).toLowerCase().replace(/\s+/g," ").trim();
    if(unicos.has(clave)&&unicos.get(clave)?.precio!==precio)throw Error("Precios contradictorios en "+id);
    unicos.set(clave,{nombre,tipo,precio,url,observadoEn});
  }
  if(unicos.size<Math.max(min,anterior*0.65))throw Error("Cobertura insuficiente en "+id);
  return [...unicos.values()];
}
export async function leerBar(db:Db){
  const hoy=diaChile(new Date()),ayer=diasAntes(hoy,1);
  const docs=await coleccionBar(db).find({_id:{$in:idsBar.flatMap(id=>[id+":"+hoy,id+":"+ayer])}},{maxTimeMS:5000}).toArray();
  return idsBar.flatMap(id=>{
    const doc=docs.find(d=>d._id===id+":"+hoy)??docs.find(d=>d._id===id+":"+ayer);
    if(id==="liquidos"&&doc?.sucursal!=="rengo-769")return [];
    return doc?doc.filas.map(f=>({...f,tienda:fuentesBar[id].nombre})):[];
  });
}

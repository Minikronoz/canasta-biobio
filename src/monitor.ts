import {pasilloCongeladosOFiambres} from "./categorias.js";
import {caida} from "./calidad.js";
import {diasAntes} from "./detector.js";
import {rutasCuenta,rutasAlvi} from "./rutas-web.js";

export const nombres:Record<string,string>={jumbo:"Jumbo",santaisabel:"Santa Isabel",unimarc:"Unimarc",acuenta:"aCuenta",alvi:"Alvi"};
export const etiquetas:Record<string,string>={despensa:"Despensa",bebidas:"Bebidas",botilleria:"Botillería",lacteos:"Lácteos",yoghurt:"Yogur",carnes:"Carnes",quesos:"Quesos",cecinas:"Cecinas",frutas:"Frutas y verduras",limpieza:"Limpieza",congelados:"Congelados",panaderia:"Panadería",mascotas:"Mascotas",higiene:"Higiene",desayuno:"Desayuno",belleza:"Belleza",mantequillas:"Mantequillas",helados:"Helados",hamburguesas:"Hamburguesas",apanados:"Apanados",pulpas:"Frutas congeladas",cultivadas:"Leches cultivadas",manjar:"Manjar",comidas:"Comidas congeladas",churrascos:"Churrascos",hielo:"Hielo",parrilleros:"Parrilleros",encurtidos:"Encurtidos","snacks":"Dulces y snacks","bebe":"Bebé y juegos","hogar":"Hogar y tecnología","huevos":"Huevos y mantequillas","postres":"Postres","preparados":"Comidas preparadas","vegetales":"Alternativas vegetales","refrigerados":"Refrigerados"};
export type Lote={dia:string;cadena:string;categoria:string;hora:number;total:number;precio:number;agotados:number};
export type Tarea={cadena:string;inicio:number;segundos:number|null;estado:string;fallos:string[];run:number};
export function origen(fuente:string,categoria:string){
  let url;
  try{url=new URL(fuente)}catch{return}
  const cadena=Object.keys(nombres).find(c=>url.hostname==="www."+c+".cl");
  if(!cadena)return;
  const ruta=url.pathname.replace(/\/$/,"");
  if(cadena==="acuenta"||cadena==="alvi"){
    const mapa=cadena==="acuenta"?rutasCuenta:rutasAlvi;
    const prefijo=cadena==="acuenta"?"/ca/":"/category/";
    categoria=Object.keys(mapa).find(k=>ruta===prefijo+mapa[k]![1])??categoria;
  }else if(ruta.endsWith("/yoghurt"))categoria="yoghurt";
  if(cadena==="jumbo"||cadena==="santaisabel")categoria=pasilloCongeladosOFiambres(ruta)??categoria;
  return {cadena,categoria};
}


export type Traslados=Map<string,Map<string,number>>;
export function mover(m:Traslados,antes:ReturnType<typeof origen>,hoy:ReturnType<typeof origen>,cantidad:number){
  if(!antes||!hoy||antes.cadena!==hoy.cadena||antes.categoria===hoy.categoria)return;
  const clave=antes.cadena+"/"+antes.categoria;
  const destinos=m.get(clave)??new Map<string,number>();
  destinos.set(hoy.categoria,(destinos.get(hoy.categoria)??0)+cantidad);
  m.set(clave,destinos);
}
export function resumen(lotes:Lote[],dia:string,tareas:Tarea[],movimientos:Traslados=new Map(),verificadas?:Set<string>){
  const ayer=diasAntes(dia,1);
  const sumar=(a:Lote[])=>a.reduce((s,x)=>s+x.total,0);
  return Object.entries(nombres).map(([id,nombre])=>{
    const tarea=tareas.find(t=>t.cadena===id);
    const deTienda=lotes.filter(l=>l.cadena===id);
    const hoy=deTienda.filter(l=>l.dia===dia),previos=deTienda.filter(l=>l.dia===ayer);
    const evaluar=tarea?.estado!=="en curso" && (!!tarea||hoy.length>0);
    const claves=new Set([...hoy,...previos].map(l=>l.categoria).concat(tarea?.fallos??[]));
    const categorias=[...claves].map(k=>{
      const a=hoy.filter(l=>l.categoria===k);
      // Las fuentes antiguas de aCuenta agrupaban yogur y botillería.
      const sub=k==="bebidas"?"botilleria":k==="lacteos"?"yoghurt":"";
      const separado=(xs:Lote[])=>xs.some(x=>x.categoria===sub);
      const comparable=id!=="acuenta"||!sub||separado(hoy)===separado(previos);
      const previo=comparable?sumar(previos.filter(l=>l.categoria===k)):0,total=sumar(a);
      const hora=Math.max(0,...a.map(l=>l.hora));
      const fallo=!!tarea?.fallos.includes(k);
      const destinos=movimientos.get(id+"/"+k);
      const traslado=[...(destinos??[])].map(([destino,n])=>n+" a "+(etiquetas[destino]??"Otros")).join(", ");
      const movidos=[...destinos?.values()??[]].reduce((s,n)=>s+n,0);
      const baja=evaluar && caida(total+movidos,previo);
      const pendiente=verificadas?!verificadas.has(id+'/'+k):!!tarea && hora<tarea.inicio;
      return {traslado,movidos,nombre:etiquetas[k]??"Otros",total,previo,hora,fallo,baja,pendiente,
        precio:a.reduce((s,x)=>s+x.precio,0),agotados:a.reduce((s,x)=>s+x.agotados,0)};
    }).sort((a,b)=>Number(b.fallo)-Number(a.fallo)||Number(b.baja)-Number(a.baja)||b.total-a.total);
    const total=sumar(hoy),previo=sumar(previos);
    const alerta=!!(tarea?.estado==="success" && !hoy.some(x=>x.hora>=tarea.inicio))||!!(tarea && !["success","en curso"].includes(tarea.estado))||categorias.some(c=>c.baja||c.fallo)||(evaluar && caida(total,previo));
    return {id,nombre,total,previo,alerta,tarea,categorias,
      precio:hoy.reduce((s,x)=>s+x.precio,0),agotados:hoy.reduce((s,x)=>s+x.agotados,0),
      recientes:tarea?sumar(hoy.filter(l=>l.hora>=tarea.inicio)):null,
      hora:Math.max(0,...hoy.map(l=>l.hora))};
  });
}

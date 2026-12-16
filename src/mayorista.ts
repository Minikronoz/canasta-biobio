export type Tramo={desde:number;precio:number};
export type Mayorista={tramos:Tramo[];medida:{unidad:"kg"|"L"|"un";cantidad:number}|null};

// Solo tramos por unidad del mismo producto. Sin extrapolar ofertas ni mezclar packs.
export function niveles(texto:string,regular:number):Tramo[]{
  const bloque=texto.replace(/\s+/g,"").match(/Preciosocio(.+?)Precioregular/i)?.[1];
  if(!bloque)return [];
  const partes=bloque.split(/Desde/i);
  if(partes.shift()!==""||!partes.length)return [];
  const salida:Tramo[]=[];
  for(const s of partes){
    const m=s.match(/^(\d+)un\$(\d{1,3}(?:\.\d{3})*|\d+)c\/u(?:Ahorra\d+%)?$/i);
    if(!m)return [];
    const desde=Number(m[1]),precio=Number(m[2]!.replaceAll(".",""));
    if(!Number.isSafeInteger(precio)||precio<1||precio>regular||desde<1||desde>999)return [];
    salida.push({desde,precio});
  }
  salida.sort((a,b)=>a.desde-b.desde);
  if(salida.some((x,i)=>i>0&&(x.desde===salida[i-1]!.desde||x.precio>salida[i-1]!.precio)))return [];
  return salida;
}
// Si la ficha contradice al título, conservar solo el precio por envase.
export function validarMedida(m:Mayorista["medida"],nombre:string):Mayorista["medida"]{
  if(!m||/\d\s*(?:mts?|metros?|cm|mm)\b/i.test(nombre))return null;
  const declaradas=[...nombre.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|cc|lt|l|un|unidades?)\b/gi)];
  for(const [,valor,u] of declaradas){
    const otra=leerMedida(valor!+u!);
    if(!otra||otra.unidad!==m.unidad||otra.cantidad!==m.cantidad)return null;
  }
  return m;
}
export function medidaMayorista(formato:string,nombre:string):Mayorista["medida"]{
  return validarMedida(leerMedida(formato,nombre),nombre);
}
function leerMedida(formato:string,nombre=""):Mayorista["medida"]{
  const m=formato.trim().toLowerCase().match(/^(\d+(?:[.,]\d{1,2})?)\s*(kg|kilos?|g|gr|gramos?|ml|cc|l|lt|litros?|un|unidades?)$/);
  if(!m||/\b(aprox|granel|peso variable|drenado)\b|\+|\d\s*[x×]\s*\d/i.test(nombre))return null;
  const u=m[2]!;
  const unidad=u.startsWith("u")?"un":/^(?:l|ml|cc)/.test(u)?"L":"kg";
  const cantidad=Number(m[1]!.replace(",","."))/(/^(g|ml|cc)/.test(u)?1000:1);
  if(cantidad<=0||unidad==="un"&&!Number.isInteger(cantidad))return null;
  if(unidad!=="un"&&/\b(?:pack|caja de)\b|\d+\s*un\b/i.test(nombre))return null;
  return {unidad,cantidad};
}

import {normalizar} from "./busqueda.js";

export type FichaMayorista={
  id:string;nombre:string;marca:string|null;imagen?:string;categoria:string;
  url:string;precio:number;observadoEn:string;mayorista:Mayorista;
};
export function ofertaVolumen(p:FichaMayorista){
  const socio=p.mayorista.tramos.find(t=>t.desde===1)?.precio??p.precio;
  const volumen=p.mayorista.tramos.find(t=>t.desde>1&&t.precio<socio);
  if(!volumen)return null;
  const medida=validarMedida(p.mayorista.medida,p.nombre);
  if(medida!==p.mayorista.medida)p={...p,mayorista:{...p.mayorista,medida}};
  return {p,volumen,socio,busqueda:normalizar(p.nombre+" "+(p.marca??"")),
    referencia:medida?volumen.precio/medida.cantidad:volumen.precio,
    ahorro:(socio-volumen.precio)*volumen.desde};
}
export type Escala=NonNullable<ReturnType<typeof ofertaVolumen>>;
export function paginaMayorista(lista:Escala[],q:URLSearchParams,dia:string){
  const categoria=q.get("categoria"),unidad=q.get("unidad"),orden=q.get("orden");
  const palabras=normalizar((q.get("buscar")??"").slice(0,100)).split(/\s+/).filter(Boolean);
  const limite=Number(q.get("maximo"))||Infinity;
  const vigentes=lista.filter(x=>x.p.observadoEn===dia);
  const ids=q.get("ids");
  if(ids!==null){
    const elegidos=new Set(/^[a-f0-9]{24}(,[a-f0-9]{24}){0,99}$/.test(ids)?ids.split(","):[]);
    return {dia,items:vigentes.filter(x=>elegidos.has(x.p.id)).map(({p,volumen,socio})=>({...p,minimo:volumen.desde,socio}))};
  }
  const filas=vigentes.filter(x=>(!categoria||x.p.categoria===categoria)&&(!unidad||x.p.mayorista.medida?.unidad===unidad)
    &&x.volumen.desde<=limite&&palabras.every(t=>x.busqueda.includes(t)));
  if(orden==="medida"&&unidad)filas.sort((a,b)=>a.referencia-b.referencia);
  else if(orden==="total")filas.sort((a,b)=>a.volumen.precio*a.volumen.desde-b.volumen.precio*b.volumen.desde);
  else if(orden==="ahorro")filas.sort((a,b)=>b.ahorro-a.ahorro);
  const paginas=Math.max(1,Math.ceil(filas.length/24));
  const pagina=Math.max(1,Math.min(paginas,Math.floor(Number(q.get("pagina"))||1)));
  return {dia,pagina,paginas,total:filas.length,categorias:[...new Set(vigentes.map(x=>x.p.categoria))],
    items:filas.slice((pagina-1)*24,pagina*24).map(({p,volumen,socio})=>({...p,minimo:volumen.desde,socio}))};
}

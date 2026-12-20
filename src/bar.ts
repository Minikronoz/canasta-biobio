import {formatoBebida} from "./precio-litro.js";
import type {Oferta} from "./catalogo.js";

export type FichaBar={nombre:string;tipo:string;precio:number;url:string;observadoEn:string;tienda:string;imagen?:string|undefined;marca?:string|null|undefined};
export function seleccionBar(grupos:{ofertas:(Oferta|null)[]}[],tiendas:readonly (readonly string[])[],extras:FichaBar[]=[]){
  const filas:FichaBar[]=[];
  for(const g of grupos)g.ofertas.forEach((p,i)=>{
    if(!p||p.muestra||!["cervezas","botilleria"].includes(p.categoria)||!p.precio||
      !["publicado","disponible"].includes(p.disponibilidad)||(p.antiguedad??0)>1)return;
    const {nombre,precio,url,observadoEn,imagen,marca}=p;
    filas.push({nombre,precio,url,observadoEn,imagen,marca,tipo:p.categoria,tienda:tiendas[i]![1]!});
  });
  return filas.concat(extras);
}
export const normal=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function categoriaBar(nombre:string,tipo:string){
  const n=normal(nombre);
  if(/\b(cero alcohol|sinzero|sin alcohol|libre de alcohol|desalcoholizad[oa]|alcohol free|non alcoholic|sin alc)\b|(?:^|\s)0(?:[.,]0+)?\s*(?:°|º|%|\balcohol\b)|\b0[.,]0\b/.test(n))return "";
  if(/\bzero\b/.test(n)&&/\b(cerveza|vino|espumante)\b/.test(n+" "+tipo))return "";
  if(tipo==="combo"||/\s\+\s/.test(n))return "Combos";
  const base=normal((tipo.endsWith("y otros")?"":tipo)+" "+n);
  if(/\bcervezas?\b/.test(base))return "Cervezas";
  if(/\b(?:espumantes?|champagne)\b/.test(base))return "Espumantes";
  if(/\bvinos?\b/.test(base))return "Vinos";
  if(/^bourbon\b/.test(n))return "Whisky";
  const grados=n.match(/(\d+(?:[.,]\d+)?)\s*[°º%]/);
  if(/\b(coctel|cocktail|sour|mojito|spritz|gin tonic|cooler|ice|tonica|cola|coke|latas?|spirit vodka|vodka spirit|cola de mono|ready to drink)\b/.test(n)||
     (grados&&Number(grados[1]!.replace(",","."))<20))return "Preparados";
  for(const t of ["Gin","Ron","Whisky","Vodka","Tequila","Pisco","Brandy","Cognac","Jerez"]){
    if(new RegExp("\\b"+t.toLowerCase()+"s?\\b").test(base.replace("whiskey","whisky")))return t;
  }
  return "Otros licores";
}
export function volumenBar(nombre:string){
  const n=normal(nombre).replace(/\b(\d)\.(\d{3})\s*(cc|ml)\b/g,"$1$2 $3");
  if(/\+|incluye|bipack|combo|promo|gratis|regalo|hielo|\b(?:six|four|doble pack)\b/.test(n))return null;
  const post=n.match(/(?:cc|ml|lt?|litros?)\s*x\s*(\d+)\s*$/);
  const ficha=formatoBebida(post?n.replace(/x\s*\d+\s*$/,""):n,5000);
  if(post){
    const cantidad=Number(post[1]);
    return ficha?.unidades===1&&cantidad>1&&cantidad<=100?cantidad*ficha.ml:null;
  }
  if(!ficha||ficha.unidades===1&&(/\b(pack|caja|botellas|unidades|latas)\b|[x×]\s*\d/.test(n)))return null;
  return ficha.unidades*ficha.ml;
}

import {niveles,medidaMayorista} from "./mayorista.js";
import {load} from "cheerio/slim";

export function leerAlvi(html:string,pagina:number,fuente:string){
  const $=load(html);
  const enlaces=$('a[href^="/product/"][title]').toArray();
  const items=[];
  for(const a of enlaces){
    const link=$(a);
    const card=link.parent().parent().parent();
    const url=new URL(link.attr("href")!,fuente);
    const name=link.attr("title")?.trim();
    if(!name||url.origin!=="https://www.alvi.cl"||!url.pathname.startsWith("/product/")||
       card.find('a[href^="/product/"]').length!==1)throw Error("Ficha Alvi inesperada");
    const marca=link.parent().children("p").first().text().trim();
    const img=card.find("img").first().attr("src");
    const image=img?.startsWith("https://")?img:null;
    if(card.find('button[disabled][aria-label="Sin stock"]').length===1){
      items.push({name,url:url.href,brand:marca?{name:marca}:null,image,offers:{price:null,availability:"OutOfStock"},
        precioLitroPublicado:null,pagina,fuente,observadoEn:new Date()});
      continue;
    }
    const regular=card.find("p").filter((_,e)=>$(e).text().trim()==="Precio regular");
    if(regular.length!==1||!card.find('button[aria-label="Agregar"]:not([disabled]):not([aria-disabled=true])').length)continue;
    const bloque=regular.parent().parent().text().replace(/\s/g,"");
    const monto=bloque.match(/^Precioregular\$(\d{1,3}(?:\.\d{3})*|\d+)c\/u$/);
    if(!monto)continue;
    const price=Number(monto[1]!.replaceAll(".",""));
    if(!Number.isSafeInteger(price)||price<=0)continue;
    const copia=card.clone();
    copia.find("svg,style,script").remove();
    const tramos=niveles(copia.text(),price);
    const formato=link.parent().find("p").last().text().trim();
    const mayorista=tramos.length?{tramos,medida:medidaMayorista(formato,name)}:null;
    items.push({name,url:url.href,brand:marca?{name:marca}:null,image,mayorista,offers:{price,availability:"InStock"},
      precioLitroPublicado:null,pagina,fuente,observadoEn:new Date()});
  }
  return {items,total:enlaces.length};
}

// Solo tolerar una ficha ausente cuando la cobertura final siga siendo válida.
// No aceptar páginas de error ni relajar las comprobaciones de precios.
export function validarPaginaAlvi(esperadas:number,tarjetas:number,leidas:number){
  if(tarjetas===esperadas&&leidas>0)return;
  if(esperadas>=20&&tarjetas===esperadas-1&&leidas>=Math.ceil(esperadas*0.95)){
    console.warn("::warning::Alvi mostró "+tarjetas+" de "+esperadas+" tarjetas. Se comprobará la cobertura total.");
    return;
  }
  throw Error("Página incompleta de Alvi: "+tarjetas+" tarjetas de "+esperadas+", "+leidas+" fichas legibles");
}

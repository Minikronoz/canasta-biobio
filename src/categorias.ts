import {writeFileSync, mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import process from "node:process";
const rutas = {
  snacks:["chocolates-galletas-y-snacks","desayuno-y-dulces"],
  bebe:["bebe-y-jugueteria","bebes-y-ninos"],
  higiene:["belleza-y-cuidado-personal","perfumeria"],
  hogar:["hogar-electro-y-libreria","hogar"],
  preparados:["","platos-preparados"],
  huevos:["lacteos-huevos-y-congelados/huevos",""],
  mantequillas:["lacteos-huevos-y-congelados/mantequillas-y-margarinas",""],
  helados:["lacteos-huevos-y-congelados/helados-y-postres",""],
  postres:["lacteos-huevos-y-congelados/postres-refrigerados",""],
  hamburguesas:["lacteos-huevos-y-congelados/hamburguesas",""],
  apanados:["lacteos-huevos-y-congelados/nuggets-apanados-y-embutidos",""],
  pulpas:["lacteos-huevos-y-congelados/frutas-y-pulpas-congeladas",""],
  cultivadas:["lacteos-huevos-y-congelados/leches-cultivadas-y-bebidas-lacteas",""],
  manjar:["lacteos-huevos-y-congelados/manjar-y-dulce-de-leche",""],
  comidas:["lacteos-huevos-y-congelados/comidas-congeladas",""],
  churrascos:["lacteos-huevos-y-congelados/churrascos-lomitos-y-otros",""],
  vegetales:["lacteos-huevos-y-congelados/bebidas-vegetales","veganos-y-vegetarianos"],
  hielo:["lacteos-huevos-y-congelados/hielo",""],
  parrilleros:["quesos-y-fiambres/salchichas-y-parrilleros",""],
  encurtidos:["quesos-y-fiambres/aceitunas-pepinillos-y-otros",""],
  frutas:["frutas-y-verduras","frutas-y-verduras"],
  panaderia:["panaderia-y-pasteleria","panaderia-y-pasteleria"],
  mascotas:["mascotas","mascotas"],
  yoghurt:["lacteos-huevos-y-congelados/yoghurt",""],
  despensa:["despensa","despensa"],
  lacteos:["lacteos-huevos-y-congelados/leches","lacteos-huevos-y-refrigerados"],
  quesos:["quesos-y-fiambres/quesos","quesos-y-fiambres/quesos"],
  cecinas:["quesos-y-fiambres/fiambres","quesos-y-fiambres/fiambres-y-embutidos"],
  carnes:["carnes-y-pescados","carnes"],
  bebidas:["licores-bebidas-y-aguas","bebidas-y-licores"],
  limpieza:["limpieza","limpieza"],
  congelados:["lacteos-huevos-y-congelados/verduras-congeladas","congelados"]
};
export function categoriaDe(args:string[]){
  const clave=args.find(a=>a.startsWith("--categoria="))?.slice(12)??"despensa";
  if(!Object.hasOwn(rutas,clave))throw new Error("Categoría desconocida");
  return clave as keyof typeof rutas;
}
export function ruta(cadena:string, categoria:keyof typeof rutas){
  if(cadena==="santa-isabel" && categoria==="bebidas")return "botilleria";
  if(cadena==="santa-isabel"){
    if(categoria==="higiene")return "cuidado-personal-y-bebe";
    if(categoria==="bebe")return "cuidado-personal-y-bebe/bebe";
    if(categoria==="hogar")return "hogar-jugueteria-y-libreria";
    if(categoria==="preparados")return "comidas-preparadas";
  }
  const ruta=rutas[categoria][cadena==="unimarc"?1:0];
  if(!ruta)throw Error("Subcategoría no disponible para "+cadena);
  return ruta;
}
// En el monitor se conserva el pasillo de origen aunque varios se agrupen en el catálogo.
export function pasilloCongeladosOFiambres(path:string){
  return (Object.keys(rutas) as (keyof typeof rutas)[]).find(k=>{
    const slug=rutas[k][0];
    return slug?.includes("/")&&path==="/"+slug;
  });
}
type Muestra={name:string;url:string;brand?:{name:string}|null|undefined;image?:string|null|undefined;offers?:{price?:number|null|undefined;availability?:string|null|undefined}|null|undefined;observadoEn:Date};
export function muestra(origen:string,categoria:string,items:Muestra[]){
  if(!process.argv.includes("--muestra"))return;
  mkdirSync(".muestras",{recursive:true});
  writeFileSync(".muestras/"+origen+"-"+categoria+".json",JSON.stringify(items.map(p=>({
    origen,categoria,id:createHash("sha256").update(p.url).digest("hex").slice(0,24),
    nombre:p.name,marca:p.brand?.name??null,imagen:p.image,url:p.url,precio:p.offers?.price??null,
    disponibilidad:p.offers?.availability?.endsWith("InStock")?(origen.endsWith("-web")?"publicado":"disponible"):"desconocida",
    observadoEn:p.observadoEn,muestra:true
  }))));
}

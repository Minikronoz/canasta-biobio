import {writeFileSync, mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import process from "node:process";
const rutas = {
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
  const ruta=rutas[categoria][cadena==="unimarc"?1:0];
  if(!ruta)throw Error("Subcategoría no disponible para "+cadena);
  return ruta;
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

import {normalizar} from "./busqueda.js";
import {tiendas,type Oferta} from "./catalogo.js";
import {basicoVerificado} from "./referencia.js";

export const categoriasRanking={
  despensa:"Despensa",refrescos:"Bebidas",cervezas:"Cervezas",lacteos:"Lácteos",
  quesos:"Quesos",cecinas:"Cecinas",carnes:"Carnes",limpieza:"Limpieza",
  congelados:"Congelados",botilleria:"Botillería",frutas:"Frutas y verduras",
  panaderia:"Panadería",higiene:"Higiene",mascotas:"Mascotas"
};
export const cadenasRanking=tiendas.filter(([o])=>["jumbo-web","santa-isabel-web","unimarc-web","acuenta-web","alvi-web"].includes(o));
export const minimoRanking=5;
type Grupo={ofertas:(Oferta|null)[];formato:string};
type Fila={nombre:string;precios:Map<number,number|null>};
const cache=new WeakMap<Grupo[],ReturnType<typeof construir>>();

function clave(p:Oferta,formato:string,verificado:string|undefined){
  const marca=normalizar(p.marca??"");
  if(!marca||/^(?:otros?|varios|generico|sin marca|no aplica)$/.test(marca))return;
  const nombre=normalizar(p.nombre);
  if(verificado)return {id:"ficha:"+verificado,nombre:verificado};
  if(!formato||/[+%]|[.,]\d{3}\s*(?:g|ml)\b/i.test(p.nombre))return;
  if(!p.bebida && (/[×]|\d\s*x\s*\d|\b(pack|combo|unidades|granel|aprox|surtido)\b/i.test(p.nombre)))return;
  if(p.bebida && (!p.bebida.unidades||!p.bebida.ml))return;
  // Conservar variedad, envase y calificadores. Nunca decidir por precio.
  const palabras=(" "+nombre+" ").replace(" "+marca+" "," ").split(" ")
    .filter(t=>t && !["de","del","la","el"].includes(t));
  if(!palabras.some(t=>/^[a-z]{3}/.test(t)))return;
  const id=[marca,formato,palabras.sort().join(" ")].join("|");
  return {id,nombre:nombre.includes(marca)?p.nombre:p.nombre+" · "+p.marca};
}

function construir(grupos:Grupo[],dia:string){
  const categorias=new Map<string,Map<string,Fila>>();
  const pos=tiendas.map(([o])=>cadenasRanking.findIndex(([c])=>c===o));
  for(const g of grupos)g.ofertas.forEach((p,i)=>{
    const k=pos[i]!;
    if(!p||k<0||p.muestra||!Object.hasOwn(categoriasRanking,p.categoria))return;
    const verificado=basicoVerificado(tiendas[i]![0],p);
    const categoria=verificado?"despensa":p.categoria;
    const ficha=clave(p,g.formato,verificado);
    if(!ficha)return;
    const mapa=categorias.get(categoria)??new Map<string,Fila>();
    categorias.set(categoria,mapa);
    const fila=mapa.get(ficha.id)??{nombre:ficha.nombre,precios:new Map<number,number|null>()};
    const valido=p.observadoEn===dia && ["publicado","disponible"].includes(p.disponibilidad) && Number.isSafeInteger(p.precio) && Number(p.precio)>0;
    // Dos fichas similares en una misma cadena hacen ambigua su participación.
    fila.precios.set(k,!fila.precios.has(k)&&valido?p.precio:null);
    mapa.set(ficha.id,fila);
  });
  const filas=new Map<string,Fila[]>();
  for(const [cat,mapa] of categorias){
    filas.set(cat,[...mapa.values()].filter(f=>[...f.precios.values()].filter(Boolean).length>=2));
  }
  return {dia,filas};
}

export function ranking(grupos:Grupo[],dia:string,categoria:string,seleccion?:number[]){
  let datos=cache.get(grupos);
  if(datos?.dia!==dia){datos=construir(grupos,dia);cache.set(grupos,datos)}
  const filas=datos.filas.get(categoria)??[];
  const comunes=(ids:number[])=>filas.filter(f=>ids.every(i=>f.precios.get(i)));
  const indices=cadenasRanking.map((_,i)=>i);
  let ids=seleccion??[];
  if(!seleccion){
    // Maximizar cobertura de tiendas y luego de productos, sin mirar importes.
    let n=0;
    for(let mascara=1;mascara<2**indices.length;mascara++){
      const grupo=indices.filter(i=>mascara & (1<<i));
      if(grupo.length<Math.max(2,ids.length))continue;
      const cantidad=comunes(grupo).length;
      if(cantidad>=minimoRanking && (grupo.length>ids.length||cantidad>n)){
        ids=grupo;n=cantidad;
      }
    }
    if(!ids.length)ids=indices;
  }
  const muestra=comunes(ids);
  const valido=muestra.length>=minimoRanking;
  const posiciones=valido?ids.map(i=>({
    i,total:muestra.reduce((s,f)=>s+f.precios.get(i)!,0)
  })).sort((a,b)=>a.total-b.total):[];
  const productos=muestra.map(f=>{
    const precios=ids.map(i=>f.precios.get(i)!);
    return {nombre:f.nombre,precios,diferencia:Math.max(...precios)-Math.min(...precios)};
  }).sort((a,b)=>b.diferencia-a.diferencia||a.nombre.localeCompare(b.nombre,"es"));
  return {dia,categoria,categorias:categoriasRanking,tiendas:cadenasRanking,minimo:minimoRanking,ids,posiciones,productos};
}

import {seleccionBar} from "/motor/bar.js";
import {consultar,paginaDestacada,coincideId} from "/motor/catalogo.js";
import {alternativas} from "/motor/alternativas.js";

const ruta="/api/descarga";
async function leer(res){
  const lector=res.body.pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()).getReader();
  let meta,resto="";
  const grupos=[];
  while(true){
    const {done,value}=await lector.read();
    if(done)break;
    const lineas=(resto+value).split("\n");
    resto=lineas.pop();
    for(const linea of lineas){
      if(!meta)meta=JSON.parse(linea);
      else grupos.push(...JSON.parse(linea));
    }
  }
  if(resto||meta?.version!==1||!grupos.length||grupos.length!==meta.total)throw Error();
  return {meta,grupos};
}

async function guardar(){
  const res=await fetch(ruta,{cache:"no-store",signal:AbortSignal.timeout(120000)});
  if(!res.ok)throw Error();
  const blob=await res.blob();
  const {meta}=await leer(new Response(blob));
  const cache=await caches.open("canasta-datos-1");
  await cache.put(ruta,new Response(blob,{headers:{"X-Guardado":String(meta.guardado)}}));
  return meta.guardado;
}

function resolver(url,{grupos,meta}){
  const {pathname,searchParams:q}=new URL(url,location.origin);
  const {dia,activas,canalesSeccion,portada,tiendas,categorias,muestra}=meta;
  if(pathname==="/api/bar")return seleccionBar(grupos,tiendas,meta.botillerias);
  if(pathname==="/api/portada")return meta;
  if(pathname==="/api/destacados")return paginaDestacada(grupos,q.get("tipo"),q.get("categoria")??"",q.get("origen")??"",Number(q.get("pagina")??1));
  const ids=new Set(q.get("ids")?.split(","));
  if(q.get("modo")==="listas")return grupos.filter(g=>g.ofertas.some(p=>coincideId(p,ids))).map(g=>g.ofertas);
  if(q.get("modo")==="alternativas")return {dia,filas:alternativas(grupos,[...ids],dia)};
  if(!q.has("tiendas"))q.set("tiendas",activas.map(t=>t[0]).join(","));
  const {filas,...info}=consultar(grupos,q);
  return {...info,canalesSeccion:canalesSeccion[q.get("categoria")??""],portada:q.get("portada")==="1"?portada:undefined,
    tiendas,activas,categorias,muestra,filas:filas.map(({ofertas,completas,diferencia})=>({completas,diferencia,visibles:ofertas.map(Boolean)}))};
}

let datos;
onmessage=async({data:{id,url}})=>{
  try{
    if(!url)return postMessage({id,resultado:await guardar()});
    datos??=caches.match(ruta,{cacheName:"canasta-datos-1"}).then(leer);
    const copia=await datos;
    postMessage({id,resultado:resolver(url,copia),fecha:copia.meta.guardado});
  }catch{datos=undefined;postMessage({id,error:true})}
};

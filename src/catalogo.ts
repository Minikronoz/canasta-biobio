import {familia,claveProducto,sinMedidaRepetida} from "./emparejar.js";
import {claveMarca,nombresMarca} from "./marcas.js";
import {basicoVerificado} from "./referencia.js";
import {normalizar,prepararBusqueda,relevancia} from "./busqueda.js";
import type {Evaluacion} from "./detector.js";
import {frescos,fichaFresco,fueraDeSeccion} from "./frescos.js";
import {formatoBebida} from "./precio-litro.js";
export const tiendas = [
 ["jumbo-web","Jumbo"],["santa-isabel-web","Santa Isabel"],["unimarc-web","Unimarc"],
 ["acuenta-web","aCuenta"],["lider-web","Líder"],["tottus-web","Tottus"],
 ["alvi-web","Alvi"]
] as const;
const compararNombre=new Intl.Collator("es").compare;
type LecturaCorta={dia:string;precio:number};
export type Oferta = {grupoCatalogo?:{clave:string;marca:string;nombre:string;tituloComun?:string};previa?:LecturaCorta;variantes?:{id:string;url:string}[];antiguedad?:number;imagen?:string;detector?:Evaluacion|null;precioUnidad?:number|null;precioKilo?:number|null;bebida?:FichaBebida;precioLitro?:number|null;precioLitroPublicado?:number|null;id:string; nombre:string; marca:string|null; precio:number|null; disponibilidad:string; url:string; categoria:string; observadoEn:string; anterior?:{dia:string;precio:number}|null; muestra?:boolean};
type Grupo = {fresco:ReturnType<typeof fichaFresco>|null;ofertas:(Oferta|null)[]; formato:string; busqueda:string};
const texto = (s?:string|null) => (s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const conPrecio = (p:Oferta|null):p is Oferta => !!p && (p.antiguedad??0)===0 && publicado(p);
const ayer = (p:Oferta|null):p is Oferta => !!p && p.antiguedad===1 && publicado(p);
const publicado = (p:Oferta|null):p is Oferta => !!p && ["disponible","publicado"].includes(p.disponibilidad) && Number.isSafeInteger(p.precio) && Number(p.precio)>0;
type FichaBebida={
  estilo?:string; alcohol?:string; tipo?:string; azucar?:string; gas?:string; retorno?:string;
  envase:string; unidades:number|null; ml:number|null; precioUnidad:number|null;
};
function datosCerveza(n:string){
  const grado=n.match(/(\d+(?:[.,]\d+)?)\s*(?:°|%)/);
  const abv=grado?Number(grado[1]!.replace(",",".")):null;
  const sin=/\bsin alcohol\b/.test(n) || abv===0;
  const alcohol=sin?"sin":abv===null?"":abv<5?"suave":abv<6?"media":"alta";
  const estilo=/\b(?:ipa|india pale ale)\b/.test(n)?"ipa":
    /\b(?:pilsener|pilsen|pilsner|pils)\b/.test(n)?"pilsen":
    /\b(?:stout|porter)\b/.test(n)?"negra":
    /\b(?:weissbier|weiss|weizen|witbier|trigo)\b/.test(n)?"trigo":
    /\bale\b/.test(n)?"ale":/\blager\b/.test(n)?"lager":"";
  return {estilo,alcohol};
}
function tipoRefresco(n:string){
  if(/\b(?:vino|coctel|pisco|ron|vodka|whisky|licor|cerveza|gin|espumante|en polvo)\b/.test(n))return "";
  if(/^(?:bebidas? |agua )?energ(?:etica|izante)s?\b/.test(n))return "energia";
  if(/^(?:bebidas? |agua )?(?:isotonicas?|deportivas?|hidratantes?)\b/.test(n))return "deporte";
  if(/^aguas?\b/.test(n))return "agua";
  if(/^(?:jugos?|nectar(?:es)?|limonadas?)\b/.test(n))return "jugo";
  if(/^(?:te\b|iced tea|kombucha)/.test(n))return "te";
  return /^(?:bebidas?|gaseosas?)\b/.test(n)?"bebida":"";
}
function clasificarBebida(p:Oferta):Oferta {
  // Algunas tiendas colocan los estuches con copas y los packs en pasillos de alimentos.
  if(p.categoria!=="bebidas"&&!/^(?:pack|bipack|caja)\b/i.test(p.nombre))return p;
  const n=texto(p.nombre).replace(/^(?:bipack|pack|caja)\s+(?:\d+\s*(?:un(?:idades)?\.?|x)?\s+)?/,"");
  if(p.categoria!=="bebidas"&&!/\d\s*(?:°|º|ml\b|cc\b|lt?\b)/.test(n))return p;
  const cerveza=/^cervezas?\b/.test(n);
  const tipo=tipoRefresco(n);
  if(!cerveza && !tipo){
    const alcohol=/^(?:vinos?|coctel(?:es)?|(?:gran |blend de )?pisco|ron|vodka|(?:crema (?:de )?)?whisk[e]?y|licor|gin|espumante|tequila|aperitivo|destilado|sidra|sangria|brandy|aguardiente|bourbon|cachaza|cachaca|champagne|cognac|cola de mono|fernet|jack & coke|mezcal|vermut|vermouth|sake|botanico go barman gin)\b/.test(n);
    return alcohol?{...p,categoria:"botilleria"}:p;
  }
  if(p.categoria!=="bebidas"&&!cerveza)return p;
  const envase=formatoBebida(sinMedidaRepetida(p.nombre),cerveza?1500:3000);
  const datos=cerveza?datosCerveza(n):{
    tipo,
    azucar:/\b(?:sin azucar(?:es)?(?!\s+(?:anadid|agregad))|zero|cero azucar)\b/.test(n)?"sin":/\blight\b/.test(n)?"light":"",
    gas:/\bsin gas\b/.test(n)?"sin":/\bcon gas\b/.test(n)?"con":"",
    retorno:/\b(?:no retornable|desechable)s?\b/.test(n)?"desechable":/\bretornables?\b/.test(n)?"retornable":""
  };
  const bebida={...datos,envase:/\blatas?\b/.test(n)?"lata":/\bbotellas?\b/.test(n)?"botella":"",
    unidades:envase?.unidades??null,ml:envase?.ml??null,
    precioUnidad:envase && p.precio?Math.round(p.precio/envase.unidades):null};
  // Algunas tiendas muestran la referencia de un pack distinto. Comparar el contenido real.
  const precioLitro=envase && p.precio ? Math.round(p.precio*1000/(envase.unidades*envase.ml)) : null;
  const precioLitroPublicado=p.precioLitroPublicado===precioLitro?precioLitro:null;
  return {...p,categoria:cerveza?"cervezas":"refrescos",bebida,precioLitro,precioLitroPublicado};
}
function pertenece(p:Oferta|null,categoria:string){
  return p?.categoria===categoria || (categoria==="bebidas" && (!!p?.bebida || p?.categoria==="botilleria"));
}
export const coincideId=(p:Oferta|null,ids:Set<string>)=>!!p&&(ids.has(p.id)||p.variantes?.some(v=>ids.has(v.id))===true);

// Las fichas de ambas cadenas indican variedad virgen en la descripción técnica.
function tituloFicha(p:Oferta){
  const nombre=texto(p.nombre);
  if(texto(p.marca)==="mi tierra"&&nombre==="aceite de coco mi tierra 350 g"&&
    /^https:\/\/www\.(jumbo|santaisabel)\.cl\/aceite-de-coco-mi-tierra-350-g\/p$/.test(p.url))
    return "aceite de coco virgen mi tierra frasco 350 g";
  return nombre;
}

// Agrupar presentaciones idénticas sin borrar códigos ni sumar sus historiales.
function consolidar(lista:Oferta[]){
  const p=lista[0];
  const clave=p?.grupoCatalogo?.clave;
  if(!p||lista.length<2||!p.marca||!clave)return lista;
  // Una foto o un título compartidos no prueban equivalencia. Revalidar la
  // metadata revisada en Atlas cada vez que la tienda actualiza sus fichas.
  if(!lista.every(x=>!x.muestra&&x.categoria===p.categoria&&x.grupoCatalogo?.clave===clave&&
    x.grupoCatalogo.marca===x.marca&&x.grupoCatalogo.nombre===x.nombre&&
    x.precio===p.precio&&x.disponibilidad===p.disponibilidad&&x.observadoEn===p.observadoEn))return lista;
  const [principal,...otras]=[...lista].sort((a,b)=>a.id.localeCompare(b.id));
  return [{...principal!,variantes:otras.map(({id,url})=>({id,url}))}];
}
// Una tienda rotula a veces un pack como una unidad. Con cinco veces de distancia
// el contenido no es el mismo: separar en vez de anunciar un ahorro falso.
function corteImprobable(ofertas:(Oferta|null)[]){
  const precios=ofertas.flatMap(p=>publicado(p)?[p.precio!]:[]);
  const corte=5*Math.min(...precios);
  return precios.length>1&&Math.max(...precios)>=corte?corte:0;
}
export function agrupar(catalogos:Oferta[][]) {
  const grupos = new Map<string,Oferta[][]>();
  catalogos.forEach((productos, tienda) => {
    for (const original of productos) {
      const origen=tiendas[tienda]?.[0];
      const verificado=origen && basicoVerificado(origen,original);
      const p = verificado ? {...original,categoria:"despensa"}
        : ["lacteos","refrigerados"].includes(original.categoria)&&/^huevos?\b/.test(texto(original.nombre)) ? {...original,categoria:"huevos"}
        : fueraDeSeccion(original.categoria,texto(original.nombre)) ? {...original,categoria:"otros"}
        : clasificarBebida(original);
      const clave = JSON.stringify([claveMarca(p.marca), p.grupoCatalogo?.tituloComun??tituloFicha(p)]);
      if (!grupos.has(clave)) grupos.set(clave,catalogos.map(()=>[]));
      grupos.get(clave)![tienda]!.push(p);
    }
  });
  const filas:Grupo[] = [];
  function fila(ofertas:Grupo["ofertas"]) {
    const producto = ofertas.find(Boolean)!;
    const ficha=ofertas.find(p=>p?.bebida)?.bebida;
    const alimento=ofertas.find(p=>p && frescos.includes(p.categoria));
    const fresco=alimento?fichaFresco(alimento.categoria,texto(sinMedidaRepetida(alimento.nombre))):null;
    let formato=ficha?.ml?"envase:"+ficha.unidades+":"+ficha.ml:ficha?"":formatoProducto(sinMedidaRepetida(producto.nombre));
    if(fresco){
      const m=fresco.medida;
      formato=m?m.base+":"+m.total:"";
      ofertas=ofertas.map(p=>{
        if(!p)return null;
        const valor=m && p.precio?Math.round(p.precio*(m.base==="un"?1:1000)/m.total):null;
        return {...p,precioUnidad:m?.base==="un"?valor:null,precioKilo:m?.base==="g"?valor:null,precioLitro:m?.base==="ml"?valor:null,precioLitroPublicado:null};
      });
    }
    // Usar el contenido total solo cuando el formato de despensa es inequívoco.
    if(!fresco && !ficha && producto.categoria==="despensa" && formato){
      const [base,total]=formato.split(":");
      ofertas=ofertas.map(p=>{
        if(!publicado(p) || !Number(total))return p;
        const valor=Math.round(p.precio!*(base==="un"?1:1000)/Number(total));
        if(base==="g")return {...p,precioKilo:valor};
        if(base==="ml")return {...p,precioLitro:p.precioLitro??valor};
        return {...p,precioUnidad:valor};
      });
    }
    filas.push({fresco,ofertas, formato, busqueda:normalizar(producto.nombre+" "+(producto.marca??""))});
  }
  // Liberar los contenedores por tienda a medida que se materializan las filas.
  for (const [claveGrupo,originales] of grupos) {
    grupos.delete(claveGrupo);
    const grupo=originales.map(lista=>{
      if(lista.length<2)return lista;
      const lotes=new Map<string,Oferta[]>();
      for(const p of lista){
        const clave=p.grupoCatalogo?.clave??"";
        if(!lotes.has(clave))lotes.set(clave,[]);
        lotes.get(clave)!.push(p);
      }
      return [...lotes.values()].flatMap(consolidar);
    });
    const productos = grupo.flat();
    const primero = productos[0]!;
    const mismaRuta = productos.every(p=>new URL(p.url).pathname===new URL(primero.url).pathname);
    if (grupo.every(lista=>lista.length<=1) && primero.marca && (mismaRuta || /\d/.test(primero.nombre))) {
      const ofertas=grupo.map(lista=>lista[0]??null),corte=corteImprobable(ofertas);
      if(corte){
        const caro=(p:Oferta|null)=>publicado(p)&&p.precio!>=corte;
        fila(ofertas.map(p=>caro(p)?null:p));
        fila(ofertas.map(p=>caro(p)?p:null));
      }else fila(ofertas);
    } else {
      grupo.forEach((lista,i)=>lista.forEach(p=>fila(grupo.map((_,j)=>i===j?p:null))));
    }
  }
  const combinadas=combinar(combinar(filas,false),true);
  // Mostrar una sola escritura por marca, sin tocar las fichas de origen.
  const nombres=nombresMarca(function*(){for(const lista of catalogos)for(const p of lista)yield p.marca}());
  for(const g of combinadas)g.ofertas=g.ofertas.map(p=>{
    const marca=p?.marca?nombres.get(claveMarca(p.marca)):undefined;
    return p&&marca&&marca!==p.marca?{...p,marca}:p;
  });
  return combinadas;
}

function combinar(filas:Grupo[],ampliar:boolean){
  // Conservar la ficha exacta si una cadena tiene dos candidatos equivalentes.
  const indice=new Map<string,Grupo[]>();
  for(const g of filas){
    const claves=new Set<string>();
    for(const [i,p] of g.ofertas.entries()){
      if(!p)continue;
      const origen=tiendas[i]?.[0];
      const k=claveProducto(p,g.formato,origen?basicoVerificado(origen,p):undefined,ampliar);
      if(!k||p.muestra){claves.clear();break}
      claves.add([ampliar?familia(p.categoria):p.categoria,g.formato,k.id].join("|"));
    }
    if(claves.size!==1)continue;
    const id=[...claves][0]!;
    const lista=indice.get(id)??[];
    lista.push(g);
    indice.set(id,lista);
  }
  const absorbidos=new Set<Grupo>();
  for(const lista of indice.values()){
    if(lista.length<2||lista[0]!.ofertas.some((_,i)=>lista.filter(g=>g.ofertas[i]).length>1))continue;
    if(ampliar && lista.some(g=>g.ofertas.some(p=>p && contradiceFormato(p.url,g.formato))))continue;
    const corte=corteImprobable(lista.flatMap(g=>g.ofertas));
    const caro=(g:Grupo)=>g.ofertas.some(p=>publicado(p)&&p.precio!>=corte);
    for(const [principal,...otras] of corte?[lista.filter(g=>!caro(g)),lista.filter(caro)]:[lista])for(const otra of otras){
      otra.ofertas.forEach((p,i)=>{if(p)principal!.ofertas[i]=p});
      if(!principal!.busqueda.includes(otra.busqueda))principal!.busqueda+=" "+otra.busqueda;
      absorbidos.add(otra);
    }
  }
  return filas.filter(g=>!absorbidos.has(g));
}

// Los enlaces a veces conservan el formato de una presentación antigua.
// Una contradicción impide ampliar la comparación con más tiendas.
export function contradiceFormato(url:string,formato:string){
  if(!/^(g|ml):/.test(formato))return false;
  const ruta=new URL(url).pathname.replace(/-/g," ");
  return [...ruta.matchAll(/\b(\d{1,5})\s*(grs?|g|kg|ml|cc|lts?|l)\b/gi)]
    .some(m=>formatoProducto(m[0])!==formato);
}
// Contenido total en ml, g o unidades.
export function formatoProducto(nombre:string) {
  const cantidades = [...texto(nombre).matchAll(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(mililitros?|ml|cc|cl|litros?|lts?|l|kilogramos?|kilos?|kgs?|gramos?|grs?|g|unidades|unidad|unds?|uds?|un)\b/g)];
  if (cantidades.length !== 1) return "";
  const [medida, pack, valor, unidad] = cantidades[0]!;
  const resto = nombre.slice(cantidades[0]!.index + medida.length);
  const posterior = resto.match(/^\s*[x×]\s*(\d+)\b/i);
  if (pack && posterior) return "";
  const cantidad = Number(valor!.replace(",", ".")) * Number(pack ?? posterior?.[1] ?? 1);
  const base = /^(ml|mililitro|cc|cl|l)/.test(unidad!) ? "ml" : unidad!.startsWith("u") ? "un" : "g";
  const escala = /^(l|k)/.test(unidad!) ? 1000 : unidad === "cl" ? 10 : 1;
  return cantidad > 0 ? base + ":" + Math.round(cantidad * escala * 1000) / 1000 : "";
}


export function consultar(catalogo:Grupo[], q:URLSearchParams) {
  const seleccion = new Set((q.get("tiendas") ?? tiendas.map(t=>t[0]).join(",")).split(","));
  const categoria=q.get("categoria");
  const especial=categoria==="cervezas" || categoria==="refrescos";
  const tipo=q.get("tipo"),gas=q.get("gas"),azucar=q.get("azucar"),retorno=q.get("retorno");
  const estilo=q.get("estilo"), alcohol=q.get("alcohol"), envase=q.get("envase"), pack=q.get("pack");
  const esFresco=frescos.includes(categoria??"");
  const criterios=["tipo","venta","corte","lactosa","grasa","carne","preparacion","conservacion","presentacion","recarga","concentracion"].filter(k=>q.get(k));
  const detector=q.get("detector");
  const soloBajas=q.get("rebaja")==="1";
  const tamanos=new Set<number>();
  const {terminos,correccion}=prepararBusqueda(catalogo,q.get("buscar")??"");
  const minimo=Number(q.get("desdePrecio")||0), maximo=Number(q.get("hastaPrecio")||Infinity);
  const seleccionMarcas=new Set(q.getAll("marcas").map(claveMarca));
  const disponibles=q.get("disponible")==="1";
  const marcas = new Map<string,string>();
  const ids = q.has("ids") ? new Set(q.get("ids")!.split(",")) : null;
  const orden=q.get("orden");
  const filas=[];
  for(const grupo of catalogo){
    if(!categoria&&!ids&&grupo.ofertas.some(p=>p&&(p.categoria==="cervezas"||p.categoria==="botilleria")))continue;
    if(especial){
      const unidades=grupo.ofertas.find(p=>p?.categoria===categoria)?.bebida?.unidades;
      if(unidades)tamanos.add(unidades);
    }
    if(ids && !grupo.ofertas.some(p=>coincideId(p,ids)))continue;
    if(categoria&&!grupo.ofertas.some(p=>pertenece(p,categoria)))continue;
    const puntos=relevancia(grupo.busqueda,terminos);
    if(puntos<0)continue;
    const ofertas=grupo.ofertas.map((p,i)=>{
      if(!seleccion.has(tiendas[i]![0]))return null;
      if(disponibles&&!conPrecio(p)&&!ayer(p))return null;
      if((minimo>0||maximo!==Infinity)&&(!publicado(p)||(p.antiguedad??0)>1||p.precio!<minimo||p.precio!>maximo))return null;
      if(!detector)return p;
      if(!conPrecio(p))return null;
      const estado=p.detector?.estado;
      if(detector==="ofertas")return estado==="minimo" || estado==="bajo"?p:null;
      return detector===estado?p:null;
    });
    const producto=ofertas.find(Boolean);
    if(!producto || (categoria && !ofertas.some(p=>pertenece(p,categoria))))continue;
    if(esFresco){
      // Un mismo producto puede estar en Carnes y Congelados según la tienda.
      const f=grupo.fresco?.categoria===categoria?grupo.fresco:fichaFresco(categoria!,texto(producto.nombre));
      if(!f || criterios.some(k=>f.filtros[k]!==q.get(k)))continue;
      if(orden==="unidad" && f.medida?.base!=="un")continue;
      if(orden==="kilo" && f.medida?.base!=="g")continue;
      if(orden==="litro" && f.medida?.base!=="ml")continue;
    }
    if(especial){
      const ficha=ofertas.find(p=>p?.categoria===categoria)?.bebida;
      if(categoria==="refrescos" && ((tipo && ficha?.tipo!==tipo) || (gas && ficha?.gas!==gas) ||
        (azucar && ficha?.azucar!==azucar) || (retorno && ficha?.retorno!==retorno)))continue;
      if(!ficha || (estilo && ficha.estilo!==estilo) || (envase && ficha.envase!==envase) ||
        (alcohol && ficha.alcohol!==alcohol) || (pack && String(ficha.unidades)!==pack))continue;
    }
    const comparables=ofertas.some(conPrecio)?ofertas.filter(conPrecio):ofertas.filter(ayer);
    if((especial || esFresco) && soloBajas && !comparables.some(p=>p.anterior && p.anterior.dia<p.observadoEn && p.anterior.precio>p.precio!))continue;
    const precios=comparables.map(p=>p.precio!);
    if(q.get("cobertura")==="ambos" && precios.length!==seleccion.size)continue;
    if(q.get("cobertura")==="cadenas" && precios.length<2)continue;
    const precio=precios.length?Math.min(...precios):null;
    const diferencia=precios.length>=2?Math.max(...precios)-precio!:null;
    if(producto.marca)marcas.set(claveMarca(producto.marca),producto.marca.trim());
    const kilo=orden==="kilo"?Math.min(...comparables.map(p=>p.precioKilo || Infinity)):Infinity;
    const litro=orden==="litro"?Math.min(...comparables.map(p=>p.precioLitro || Infinity)):Infinity;
    const unidad=orden==="unidad"?Math.min(...comparables.map(p=>p.precioUnidad??p.bebida?.precioUnidad??Infinity)):Infinity;
    // Ordenar por la variación del precio que encabeza la tarjeta, incluso en empates.
    const descuento=orden==="descuento"?Math.max(...ofertas.map(p=>
      conPrecio(p) && p.precio===precio && p.detector && "variacion" in p.detector
        ? -p.detector.variacion : -Infinity)):-Infinity;
    if(seleccionMarcas.size && !seleccionMarcas.has(claveMarca(producto.marca)))continue;
    filas.push({cobertura:precios.length,puntos,producto,ofertas,precio,diferencia,kilo,litro,unidad,descuento,formato:grupo.formato,completas:grupo.ofertas});
  }
  const marca=claveMarca(q.get("marca"));
  const filtradas=marca?filas.filter(f=>{
    const clave=claveMarca(f.producto.marca);
    return marcas.has(marca)?clave===marca:clave.includes(marca);
  }):filas;
  const formatos=[...new Set(filtradas.map(f=>f.formato).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
  const formato=q.get("formato");
  const resultados=formato?filtradas.filter(f=>f.formato===formato):filtradas;
  resultados.sort((a,b)=>{
    if((!orden || orden==="comparables") && a.puntos!==b.puntos)return b.puntos-a.puntos;
    if(orden==="descuento" && a.descuento!==b.descuento)return b.descuento-a.descuento;
    if(orden==="kilo" && a.kilo!==b.kilo)return a.kilo-b.kilo;
    if(orden==="unidad" && a.unidad!==b.unidad)return a.unidad-b.unidad;
    if(orden==="litro" && a.litro!==b.litro)return a.litro-b.litro;
    if(orden==="menor" || orden==="mayor"){
      if(a.precio!==b.precio)return a.precio===null?1:b.precio===null?-1:(a.precio-b.precio)*(orden==="menor"?1:-1);
    }else if(orden!=="nombre"){
      if((!orden||orden==="comparables") && a.cobertura!==b.cobertura)return b.cobertura-a.cobertura;
      const prioridad=Number(b.diferencia!==null)-Number(a.diferencia!==null);
      if(prioridad)return prioridad;
      if(orden==="ahorro" && a.diferencia!==b.diferencia)return b.diferencia!-a.diferencia!;
    }
    return compararNombre(a.producto.nombre,b.producto.nombre);
  });
  const paginas=Math.ceil(resultados.length/24);
  const pagina=Math.max(1,Math.min(paginas,Math.trunc(Number(q.get("pagina")))||1));
  const sugerencias=sugerir(resultados.map(f=>f.producto.nombre),q.get("buscar")??"");
  const packs=especial?[...tamanos].sort((a,b)=>a-b):undefined;
  const ejemplos=terminos.length?resultados.slice(0,4).map(({producto:p})=>({nombre:p.nombre,marca:p.marca,imagen:p.imagen})):[];
  return {ejemplos,correccion,packs,sugerencias,total:resultados.length,paginas,pagina,marcas:[...marcas.values()].sort((a,b)=>a.localeCompare(b,"es")),formatos,
    filas:resultados.slice((pagina-1)*24,pagina*24)};
}

export function sugerir(nombres:string[],consulta:string){
  const inicio=texto(consulta).replace(/\s+/g," ");
  if(inicio.length<2)return [];
  const opciones=new Map<string,{nombre:string;cantidad:number}>();
  for(const nombre of nombres){
    const palabras=nombre.trim().split(/\s+/);
    const desde=palabras.findIndex((_,i)=>texto(palabras.slice(i).join(" ")).startsWith(inicio));
    if(desde<0)continue;
    const base=inicio.split(" ").length;
    for(let n=base;n<=base+2 && desde+n<=palabras.length;n++){
      const frase=palabras.slice(desde,desde+n).join(" ").replace(/[,;:]$/,"");
      const clave=texto(frase);
      if(!clave.startsWith(inicio)||clave===inicio||/\b(de|con|en|sin|para|y|al|del|la|el)$/.test(clave))continue;
      const opcion=opciones.get(clave)??{nombre:frase[0]!.toUpperCase()+frase.slice(1),cantidad:0};
      opcion.cantidad++;
      opciones.set(clave,opcion);
    }
  }
  return [...opciones.values()].sort((a,b)=>b.cantidad-a.cantidad||a.nombre.localeCompare(b.nombre,"es")).slice(0,6).map(o=>o.nombre);
}


// Cada producto participa a lo sumo una vez por lista. Los índices identifican
// el canal exacto, incluso cuando una cadena ofrece retiro y precio web.
type Cambio = {completas:Grupo["ofertas"]; p:Oferta; i:number; referencia:number; dia:string; diferencia:number; otra?:number; alternativa?:Oferta};
// Juguetería, tecnología y licores siguen disponibles en su categoría y en
// «Ver más» con filtro, pero no encabezan la portada de una canasta.
export const fueraDePortada=new Set(["botilleria","cervezas","bebe","hogar"]);
// Como máximo dos artículos seguidos por categoría al inicio; el resto conserva su orden.
export function variar<T extends {p:{categoria:string}}>(lista:T[],tope=2){
  const usados=new Map<string,number>(),primero:T[]=[],despues:T[]=[];
  for(const c of lista){
    const n=usados.get(c.p.categoria)??0;
    if(n<tope){usados.set(c.p.categoria,n+1);primero.push(c)}else despues.push(c);
  }
  return [...primero,...despues];
}
function clasificar(grupos:Grupo[], categoria="", origen="", previo=false):{bajadas:Cambio[];ahorros:Cambio[]} {
  const bajadas:Cambio[]=[], ahorros:Cambio[]=[];
  const cadena=(i:number)=>{
    const origen=tiendas[i]![0];
    return origen.replace(/-web$/,"");
  };
  for(const {ofertas} of grupos){
    if(previo&&ofertas.some(conPrecio))continue;
    const admite=previo?ayer:conPrecio;
    let baja:Cambio|undefined, ahorro:Cambio|undefined;
    for(const [i,p] of ofertas.entries()){
      if(!admite(p)||p.muestra||!p.observadoEn)continue;
      // Filtrar antes de elegir el ganador conserva ofertas que no lideran el ranking general.
      if(categoria && !pertenece(p,categoria))continue;
      if(origen && tiendas[i]![0]!==origen)continue;
      const antes=p.anterior;
      if(antes && antes.dia<p.observadoEn && Number.isSafeInteger(antes.precio)){
        const diferencia=antes.precio-p.precio!;
        if(diferencia>(baja?.diferencia??0))
          baja={completas:ofertas,p,i,dia:antes.dia,referencia:antes.precio,diferencia};
      }
      for(const [j,otra] of ofertas.entries()){
        if(!admite(otra)||otra.muestra||otra.observadoEn!==p.observadoEn||cadena(i)===cadena(j))continue;
        const diferencia=otra.precio!-p.precio!;
        if(diferencia>(ahorro?.diferencia??0))
          ahorro={completas:ofertas,p,i,otra:j,alternativa:otra,dia:otra.observadoEn,referencia:otra.precio!,diferencia};
      }
    }
    if(baja)bajadas.push(baja);
    if(ahorro)ahorros.push(ahorro);
  }
  const desempate=(a:Cambio,b:Cambio)=>b.p.observadoEn.localeCompare(a.p.observadoEn) ||
    a.p.nombre.localeCompare(b.p.nombre,"es") || a.p.id.localeCompare(b.p.id);
  // Con una categoría elegida se ordena por pesos. La portada general ordena por
  // porcentaje, deja fuera fueraDePortada y reparte las categorías, para que los
  // artículos caros no acaparen la vista de una canasta de supermercado.
  const mejores=(lista:Cambio[])=>categoria?lista.sort((a,b)=>b.diferencia-a.diferencia||desempate(a,b)):
    variar(lista.filter(c=>!fueraDePortada.has(c.p.categoria))
      .sort((a,b)=>b.diferencia/b.referencia-a.diferencia/a.referencia||b.diferencia-a.diferencia||desempate(a,b)));
  if(!previo&&(!bajadas.length||!ahorros.length)){
    const anteriores=clasificar(grupos,categoria,origen,true);
    if(!bajadas.length)bajadas.push(...anteriores.bajadas);
    if(!ahorros.length)ahorros.push(...anteriores.ahorros);
  }
  return {bajadas:mejores(bajadas),ahorros:mejores(ahorros)};
}

export function destacados(grupos:Grupo[]) {
  const {bajadas,ahorros}=clasificar(grupos);
  return {bajadas:bajadas.slice(0,3),ahorros:ahorros.slice(0,3)};
}

export function paginaDestacada(grupos:Grupo[],tipo:"bajadas"|"ahorros",categoria:string,origen:string,pagina:number){
  const lista=clasificar(grupos,categoria,origen)[tipo];
  const inicio=(pagina-1)*12;
  return {total:lista.length,items:lista.slice(inicio,inicio+12)};
}

// Solo respuestas públicas sin filtros. La caché pertenece a una única
// versión del catálogo y nunca incorpora búsquedas, favoritos ni listas.
export function primerasPaginas(grupos:Grupo[],canales:string){
  const preparar=(categoria:string,orden:string)=>consultar(grupos,new URLSearchParams({
    categoria,orden,tiendas:canales,pagina:"1",cobertura:"todos"
  }));
  const general=preparar("","comparables");
  const cervezas=preparar("cervezas","litro");
  return (q:URLSearchParams)=>{
    const categoria=q.get("categoria")??"";
    const orden=q.get("orden")||"comparables";
    const base=categoria===""&&orden==="comparables"?general:
      categoria==="cervezas"&&orden==="litro"?cervezas:undefined;
    if(base && q.get("tiendas")===canales && !q.has("ids") && !q.has("marcas") &&
      (q.get("pagina")??"1")==="1" && (q.get("cobertura")||"todos")==="todos" &&
      [...q].every(([k,v])=>!v||["categoria","orden","tiendas","pagina","cobertura"].includes(k)))return base;
    return consultar(grupos,q);
  };
}

import {leerBar} from "./bar-atlas.js";
import {seleccionBar} from "./bar.js";
import {Readable} from "node:stream";
import {pipeline} from "node:stream/promises";
import {createGzip} from "node:zlib";
import {aplicarRevision,decisiones,sincronizar} from "./duplicados.js";
import {ofertaVolumen,paginaMayorista,type Mayorista,type Escala} from "./mayorista.js";
import {edadPrecio} from "./calidad.js";
import {monitorMovil} from "./monitor-movil.js";
import {panelPrivado} from "./monitor-datos.js";
import type {Configuracion} from "./monitor-claves.js";
import {ranking,cadenasRanking,categoriasRanking} from "./ranking.js";
import {alternativas} from "./alternativas.js";
import {cacheRenovable} from "./cache.js";
import {diasAntes,evaluarPrecio,type Lectura} from "./detector.js";
import {frescos} from "./frescos.js";
import {rateLimit} from "express-rate-limit";
import { verificarPerfil } from "./permisos.js";
import {porDia,fechaLocal,diaChile} from "./dia.js";
import {coincideId,agrupar, primerasPaginas, consultar, destacados, paginaDestacada, tiendas, type Oferta} from "./catalogo.js";
import {readFileSync,readdirSync} from "node:fs";
import { obtenerReferencia } from "./referencia.js";
import { calcularPrecioLitro } from "./precio-litro.js";
import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { ObjectId, MongoClient, MongoServerSelectionError, MongoError } from "mongodb";

if (existsSync(".env")) process.loadEnvFile(".env");
function registrarError(error: unknown) {
  const causas = error instanceof MongoServerSelectionError && error.reason
    ? [...error.reason.servers.values()].map(s => s.error?.cause?.name + "/" + (s.error?.cause as NodeJS.ErrnoException)?.code)
    : [];
  console.error("Consulta Atlas", error instanceof Error ? error.name : "Error", error instanceof MongoError ? error.code : "", causas);
}

const app = express();
app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.set({
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "X-Permitted-Cross-Domain-Policies": "none",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Resource-Policy": "same-origin"
  });
  if(process.env.RENDER==="true")res.set("Strict-Transport-Security","max-age=31536000");
  if(req.originalUrl.length>4096)return res.sendStatus(414);
  next();
});
const port = Number(process.env.PORT ?? 3000);
const uri = process.env["MONGODB_URI"];
const cliente = uri ? new MongoClient(uri, { serverSelectionTimeoutMS: 15000, family: 4, compressors:["zlib"] }) : null;
if (cliente) {
  try {
    await verificarPerfil(cliente,process.env.RENDER==="true"?"render":"local");
  } catch {
    await cliente.close();
    console.error("No se pudo comprobar el acceso mínimo de MongoDB.");
    process.exit(1);
  }
}
if(cliente&&process.env.RENDER==="true"){
  const refrescar=()=>sincronizar(cliente).catch(()=>console.warn("Revisiones sin sincronizar. Se conserva la última copia."));
  await refrescar();
  setInterval(refrescar,60000).unref();
}
app.get("/api/estado", (_req, res) => {
  res.json({ proyecto: "Canasta Biobío", region: "Biobío", estado: "ok" });
});
// Render añade la IP del cliente al final de X-Forwarded-For.
if(process.env.RENDER==="true")app.set("trust proxy",1);
function limitar(limit:number) {
  return rateLimit({
    windowMs:60_000, limit, standardHeaders:"draft-7", legacyHeaders:false,
    handler:(_req,res)=>{
      res.set("Cache-Control","no-store");
      res.status(429).json({error:"Demasiadas solicitudes. Espera antes de volver a intentar."});
    }
  });
}
// /api/estado ya respondió arriba y no consume cuota.
app.use("/api",limitar(120));
app.use(["/api/productos","/api/referencia"],limitar(15));
const referencias=(["original","universal"] as const).map(canasta=>
  cacheRenovable(()=>obtenerReferencia(cliente!.db("canasta_biobio"),canasta),120_000,60_000));
app.get("/api/referencia", async (req, res) => {
  const canasta=req.query["canasta"]??"original";
  if(canasta!=="original" && canasta!=="universal"){res.status(400).json({error:"Canasta desconocida"});return;}
  try {
    if (!cliente) throw new Error("Falta la conexión");
    res.json(await referencias[canasta==="original"?0:1]!());
  } catch (error) {
    registrarError(error);
    res.status(503).json({ error: "No se pudo cargar la canasta de referencia." });
  }
});
const fuentes = tiendas.map(t=>t[0]);
const web = (origen:string) => origen==="web"?"jumbo":origen.replace(/-web$/,"");
async function cargar(previas?:Map<string,Oferta[]>){
  if (!cliente) throw new Error("Falta la conexión");
  const hoy=diaChile(new Date());
  const ayer=diasAntes(hoy,1);
  const desde=diasAntes(hoy,13);
  const inicioSerie=diasAntes(hoy,32);
  const filtro={alcance:"web",sucursalId:null};
  const db=cliente.db("canasta_biobio");
  // Partir por producto mantiene juntos todos sus días y acota la memoria de $group en Atlas.
  const ids=await db.collection("productos").find({},{projection:{_id:1},sort:{_id:1},batchSize:10000}).toArray();
  type Registro=Oferta & {mayorista?:Mayorista;serie:Lectura[];minimo:number|null;cadena:string;precioLitroPublicado:number|null};
  // Reducir cada bloque antes de pedir el siguiente. Solo quedan la oferta
  // y sus referencias, nunca las series de 33 días del catálogo completo.
  const porOrigen=new Map<string,Oferta[]>();
  const volumen:Escala[]=[];
  // Reutilizar únicamente cadenas idénticas e inmutables al servir dos versiones.
  const conocidas=new Map<string,Oferta>();
  if(previas)for(const lista of previas.values())for(const p of lista)conocidas.set(p.id,p);
  function incorporar({minimo,serie,mayorista,...p}:Registro){
    const base=conocidas.get(p.id);
    if(base){
      p.id=base.id;
      if(p.url===base.url)p.url=base.url;
      if(p.imagen && p.imagen===base.imagen)p.imagen=base.imagen;
      if(p.nombre===base.nombre)p.nombre=base.nombre;
      if(p.marca===base.marca)p.marca=base.marca;
      if(p.categoria===base.categoria)p.categoria=base.categoria;
      if(p.observadoEn===base.observadoEn)p.observadoEn=base.observadoEn;
    }
    if(p.cadena==="alvi"&&mayorista&&p.disponibilidad==="disponible"&&p.precio&&p.observadoEn>=ayer&&p.observadoEn<=hoy){
      const oferta=ofertaVolumen({...p,precio:p.precio,mayorista});
      if(oferta)volumen.push(oferta);
    }
    if(p.observadoEn===hoy && p.disponibilidad==="disponible")p.detector=evaluarPrecio(hoy,p.observadoEn,p.precio,minimo,serie);
    if(p.disponibilidad==="disponible"){
      for(const l of serie)if(l.dia<p.observadoEn&&(!p.previa||p.previa.dia<l.dia))p.previa=l;
    }
    const origen=p.cadena+"-web";
    const antiguedad=edadPrecio(hoy,p.observadoEn);
    const fila={...p,antiguedad, disponibilidad:p["disponibilidad"]==="disponible"?"publicado":p["disponibilidad"],
      precioLitro:p["precioLitroPublicado"]??calcularPrecioLitro(p["nombre"],p["precio"])};
    if(!porOrigen.has(origen))porOrigen.set(origen,[]);
    porOrigen.get(origen)!.push(fila);
  }

  async function leer(inicio:number,fin:number):Promise<void>{
    const productoId={$gte:ids[inicio]!._id,$lte:ids[fin-1]!._id};
    try{
      const filas=await db.collection("observaciones").aggregate<Registro>([
      { $match: {...filtro,productoId} },
      // Consolidar primero los días chilenos con más de una lectura anterior al índice diario.
      { $project: { productoId:1, fecha:fechaLocal, dia:1, observadoEn:1, categoria:1,
          precioCLP:1, mayorista:1, precioLitroPublicado:1, disponibilidad:1 } },
      // Mantener los días antiguos para calcular el mínimo de todo el historial.
      { $group: { _id: {producto:"$productoId",dia:"$fecha"}, obs: { $top: {
          sortBy:{fecha:-1,dia:-1,observadoEn:-1,_id:-1},
          output:{dia:"$fecha",mayorista:"$mayorista",categoria:"$categoria",precioCLP:"$precioCLP",
            precioLitroPublicado:"$precioLitroPublicado",disponibilidad:"$disponibilidad"}
      } } } },
      // Primera lectura con stock de los últimos 14 días y última lectura, incluso si se agotó.
      { $set: { conPrecio: { $and: [
        {$eq:["$obs.disponibilidad","disponible"]}, {$isNumber:"$obs.precioCLP"}, {$gt:["$obs.precioCLP",0]}
      ] } } },
      { $set: { valida: {$and:["$conPrecio",{$gte:["$_id.dia",desde]}]} } },
      { $group: { _id:"$_id.producto",
        minimo:{$min:{$cond:["$conPrecio","$obs.precioCLP",null]}},
        serie:{$push:{$cond:[{$and:["$conPrecio",{$gte:["$_id.dia",inicioSerie]}]},
          {dia:"$_id.dia",precio:"$obs.precioCLP"},"$$REMOVE"]}},
        obs:{$top:{sortBy:{"_id.dia":-1},output:"$obs"}},
        previo:{$top:{sortBy:{valida:-1,"_id.dia":1},output:{$cond:["$valida","$obs",null]}}}
      } },
      { $lookup: { from: "productos", localField: "_id", foreignField: "_id", as: "producto" } },
      { $unwind: "$producto" },

      { $project: { _id: 0, id: { $toString: "$_id" }, cadena:"$producto.cadena", grupoCatalogo:"$producto.grupoCatalogo", serie:1, minimo:1, categoria:{$ifNull:["$obs.categoria","despensa"]}, mayorista:"$obs.mayorista", nombre: "$producto.nombre", marca: "$producto.marca", imagen: "$producto.imagen", url: "$producto.url",
        anterior: {$cond:[{$eq:["$previo.disponibilidad","disponible"]},
          {dia:"$previo.dia",precio:"$previo.precioCLP"},null]},
        precioLitroPublicado: "$obs.precioLitroPublicado", precio: "$obs.precioCLP", disponibilidad: "$obs.disponibilidad", observadoEn: "$obs.dia" } },

      ],{batchSize:3000}).toArray();
      for(const fila of filas)incorporar(fila);
    }catch(e){
      if(!(e instanceof MongoError&&e.code===292)||fin-inicio<2)throw e;
      const medio=Math.floor((inicio+fin)/2);
      await leer(inicio,medio);
      await leer(medio,fin);
    }
  }
  const tamano=4500;
  async function cargarBloques(inicio:number){
    for(let i=inicio;i<ids.length;i+=2*tamano)await leer(i,Math.min(ids.length,i+tamano));
  }
  await Promise.all([cargarBloques(0),cargarBloques(tamano)]);
  conocidas.clear();
  const comparar=new Intl.Collator("es").compare;
  const ordenar=(a:Pick<Oferta,"nombre"|"url">,b:Pick<Oferta,"nombre"|"url">)=>comparar(a.nombre,b.nombre)||a.url.localeCompare(b.url);
  for(const lista of porOrigen.values())lista.sort(ordenar);
  volumen.sort((a,b)=>ordenar(a.p,b.p));
  const muestra=process.env["MUESTRA_LOCAL"]==="1" && !process.env["RENDER"];
  if(muestra){
    for(const file of readdirSync(".muestras").filter(f=>f.endsWith(".json"))) for(const fila of JSON.parse(readFileSync(".muestras/"+file,"utf8"))){
      if(fila?.muestra!==true || !fuentes.includes(fila.origen) || !Number.isFinite(Date.parse(fila.observadoEn)))continue;
      if(!porOrigen.has(fila.origen))porOrigen.set(fila.origen,[]);
      const lista=porOrigen.get(fila.origen)!;
      if(!lista.some(p=>p.url===fila.url))lista.push({...fila,observadoEn:diaChile(new Date(fila.observadoEn)),precioLitro:calcularPrecioLitro(fila.nombre,fila.precio)});
    }
  }
  return prepararCatalogo(porOrigen,volumen,muestra);
}
function aprobaciones(libro:ReturnType<typeof decisiones>){
  return Object.keys(libro).filter(id=>libro[id]?.estado==="aprobado").sort().join(",");
}
function prepararCatalogo(porOrigen:Map<string,Oferta[]>,volumen:Escala[],muestra:boolean){
  const libro=decisiones();
  const grupos=agrupar(fuentes.map(o=>aplicarRevision(porOrigen.get(o)??[],libro)));
  const canalesSeccion=new Map(["cervezas","refrescos",...frescos].map(c=>[c,fuentes.filter((_,i)=>grupos.some(g=>g.ofertas[i]?.categoria===c))]));
  const oportunidades=consultar(grupos,new URLSearchParams({detector:"ofertas",orden:"descuento"})).filas.slice(0,4)
    .map(({ofertas,completas,diferencia})=>({completas,diferencia,visibles:ofertas.map(Boolean)}));
  const activas=tiendas.filter(([o])=>porOrigen.has(o));
  const pagina=primerasPaginas(grupos,activas.map(t=>t[0]).join(","));
  return {revisiones:aprobaciones(libro),volumen,pagina,canalesSeccion,oportunidades,portada:destacados(grupos),porOrigen,grupos,muestra,activas,
    categorias:[...new Set(grupos.flatMap(g=>g.ofertas.flatMap(p=>p?[p.categoria]:[])))]};
}
// Después de un periodo sin visitas, servir la última lectura mientras se
// comprueban los lotes. Renovar también al cambiar de día en Chile.
async function versionWeb(){
  const dia=diaChile(new Date());
  const lotes=await cliente!.db("canasta_biobio").collection("observaciones").aggregate([
    {$match:{alcance:"web",sucursalId:null,dia}},
    {$group:{_id:"$ejecucionId",cantidad:{$sum:1}}},
    {$sort:{_id:1}}
  ]).toArray();
  return dia+JSON.stringify(lotes);
}
let anterior:Awaited<ReturnType<typeof cargar>>|undefined;
let version="",ultimaCarga=0;
const leerCache=cacheRenovable(async()=>{
  const nueva=await versionWeb();
  if(anterior && nueva===version && Date.now()-ultimaCarga<3600_000)return anterior;
  const inicio=Date.now();
  const d=await cargar(anterior?.porOrigen);
  // Preparar el índice una sola vez para todas las categorías.
  ranking(d.grupos,diaChile(new Date()),"despensa");
  if(process.env.RENDER==="true"){
    const {heapUsed,rss}=process.memoryUsage();
    console.info("Catálogo renovado",{grupos:d.grupos.length,ms:Date.now()-inicio,
      heapMiB:Math.round(heapUsed/1048576),rssMiB:Math.round(rss/1048576)});
  }
  anterior=d;
  version=nueva;
  ultimaCarga=Date.now();
  return d;
},240_000,900_000,Date.now,()=>diaChile(new Date()));
function datos(){
  return leerCache().then(d=>{
    const ultima=aprobaciones(decisiones());
    if(ultima===d.revisiones)return d;
    const vista=prepararCatalogo(d.porOrigen,d.volumen,d.muestra);
    // Reemplazar los índices juntos, sin conservar una tercera copia al renovar.
    return Object.assign(d,vista);
  });
}
app.get("/mayorista",(_req,res)=>res.sendFile(fileURLToPath(new URL("../public/mayorista.html",import.meta.url))));
app.get("/api/mayorista",async(req,res)=>{
  try{
    const {volumen}=await datos();
    const filtros=new URLSearchParams(req.url.split("?")[1]);
    const hoy=diaChile(new Date());
    const dia=volumen.some(x=>x.p.observadoEn===hoy)?hoy:diasAntes(hoy,1);
    res.json({...paginaMayorista(volumen,filtros,dia),ayer:dia!==hoy});
  }catch(error){registrarError(error);res.sendStatus(503)}
});
const cargarBar=cacheRenovable(async()=>cliente?leerBar(cliente.db("canasta_biobio")):[],120000,60000,Date.now,()=>diaChile(new Date()));
async function botillerias(){
  try{return await cargarBar()}catch(e){registrarError(e);return []}
}
app.get("/bar",(_req,res)=>res.sendFile(fileURLToPath(new URL("../public/bar.html",import.meta.url))));
app.get("/api/bar",async(req,res)=>{
  try{
    const {grupos}=await datos();
    const filas=seleccionBar(grupos,tiendas,await botillerias());
    res.vary("Accept-Encoding").set("Cache-Control","public, max-age=120");
    if(!req.acceptsEncodings("gzip"))return res.json(filas);
    res.type("json").set("Content-Encoding","gzip");
    await pipeline(Readable.from([JSON.stringify(filas)]),createGzip({level:2}),res);
  }catch(e){if(!res.headersSent)res.sendStatus(503)}
});
const motores=new Set(["bar","catalogo","alternativas","emparejar","marcas","referencia","busqueda","frescos","precio-litro","dia"].map(n=>n+".js"));
app.get("/motor/:archivo",(req,res)=>{
  const archivo=req.params.archivo;
  if(!motores.has(archivo))return res.sendStatus(404);
  return res.sendFile(fileURLToPath(new URL("../dist/"+archivo,import.meta.url)));
});

// Solo datos del catálogo público. No materializar el JSON completo en Render.
let descargas=0;
app.get("/api/descarga",limitar(5),async(req,res)=>{
  if(descargas>=2)return res.sendStatus(503);
  descargas++;
  try{
    const {grupos,activas,categorias,canalesSeccion,portada,oportunidades,muestra}=await datos();
    const meta={botillerias:await botillerias(),version:1,total:grupos.length,guardado:Date.now(),dia:diaChile(new Date()),tiendas,activas,categorias,
      canalesSeccion:Object.fromEntries(canalesSeccion),portada,oportunidades,muestra};
    async function* bloques(){
      yield JSON.stringify(meta)+"\n";
      for(let i=0;i<grupos.length;i+=200)yield JSON.stringify(grupos.slice(i,i+200))+"\n";
    }
    res.set({"Content-Type":"application/gzip","Cache-Control":"no-store"});
    await pipeline(Readable.from(bloques()),createGzip({level:3}),res);
  }catch(error){
    if(!req.destroyed)registrarError(error);
    if(!res.headersSent&&!res.destroyed)res.sendStatus(503);
  }finally{descargas--}
});
app.get("/api/portada",async(_req,res)=>{
  try{
    const {oportunidades,portada,activas,categorias,muestra}=await datos();
    res.json({oportunidades,portada,activas,categorias,muestra,tiendas});
  }catch(error){registrarError(error);res.sendStatus(503)}
});
app.get("/api/ranking",async(req,res)=>{
  const categoria=req.query["categoria"]??"despensa";
  const filtro=req.query["tiendas"];
  if(typeof categoria!=="string"||!Object.hasOwn(categoriasRanking,categoria)||
     (filtro!==undefined && (typeof filtro!=="string"||filtro.length>120)))return res.sendStatus(400);
  const ids=typeof filtro==="string"?filtro.split(",").map(o=>cadenasRanking.findIndex(([k])=>k===o)):undefined;
  if(ids && (ids.length<2||ids.includes(-1)||new Set(ids).size!==ids.length))return res.sendStatus(400);
  try{
    const {grupos}=await datos();
    return res.json(ranking(grupos,diaChile(new Date()),categoria,ids));
  }catch(error){registrarError(error);return res.sendStatus(503)}
});
app.get("/api/tiendas",async(_req,res)=>{
  try{
    const {activas,grupos}=await datos();
    const hoy=diaChile(new Date());
    const canales=activas.map(([origen,nombre])=>{
      const i=fuentes.indexOf(origen);
      const productos=grupos.map(g=>g.ofertas[i]).filter((p):p is Oferta=>!!p&&!p.muestra);
      const ultima=productos.reduce((d,p)=>p.observadoEn>d?p.observadoEn:d,"");
      const conPrecio=productos.filter(p=>["disponible","publicado"].includes(p.disponibilidad)&&Number(p.precio)>0);
      const cobertura:Record<string,{precios:number;hoy:number}>=Object.create(null);
      for(const p of conPrecio){
        const grupo=cobertura[p.categoria]??={precios:0,hoy:0};
        grupo.precios++;
        if(p.observadoEn===hoy)grupo.hoy++;
      }
      return {origen,nombre,ultima,cobertura,recientes:conPrecio.filter(p=>(p.antiguedad??0)<=1).length,conPrecio:conPrecio.length,delDia:conPrecio.filter(p=>p.observadoEn===hoy).length};
    });
    res.set("Cache-Control","public, max-age=60").json({hoy,canales});
  }catch(e){registrarError(e);res.sendStatus(503)}
});
app.get("/api/productos",async(req,res)=>{
  const origen=req.query["origen"]??"jumbo-web";
  if(typeof origen!=="string" || (origen!=="web" && !tiendas.some(([o])=>o===origen)))return res.sendStatus(400);
  try{return res.json((await datos()).porOrigen.get(origen==="web"?"jumbo-web":origen)??[])}
  catch(e){registrarError(e);return res.sendStatus(503)}
});
app.get("/api/destacados",async(req,res)=>{
  const q=new URLSearchParams(req.url.split("?")[1]);
  const tipo=q.get("tipo"), categoria=q.get("categoria")??"", origen=q.get("origen")??"";
  const pagina=Number(q.get("pagina")??1);
  if((tipo!=="bajadas" && tipo!=="ahorros") || !Number.isSafeInteger(pagina) ||
    pagina<1 || pagina>100000 || categoria.length>50 || (origen && !fuentes.some(o=>o===origen)))
    return res.sendStatus(400);
  try{
    const {grupos,categorias}=await datos();
    if(categoria && !categorias.includes(categoria))return res.sendStatus(400);
    return res.json(paginaDestacada(grupos,tipo,categoria,origen,pagina));
  }catch(e){registrarError(e);return res.sendStatus(503)}
});
app.get("/api/catalogo",async(req,res)=>{
  const q=new URLSearchParams(req.url.split("?")[1]);
  if((q.get("buscar")?.length??0)>120 || (q.get("marca")?.length??0)>100 ||
    (q.get("ids") && !/^[a-f0-9]{24}(,[a-f0-9]{24}){0,99}$/.test(q.get("ids")!)))return res.sendStatus(400);
  try{
    const {pagina,grupos,activas,categorias,muestra,portada,canalesSeccion}=await datos();
    if(q.get("modo")==="alternativas"){
      const ids=q.get("ids");
      if(!ids)return res.sendStatus(400);
      const dia=diaChile(new Date());
      return res.json({dia,filas:alternativas(grupos,[...new Set(ids.split(","))],dia)});
    }
    if(q.get("modo")==="listas"){
      const ids=new Set(q.get("ids")?.split(","));
      return res.json(grupos.filter(g=>g.ofertas.some(p=>coincideId(p,ids))).map(g=>g.ofertas));
    }
    if(!q.has("tiendas"))q.set("tiendas",activas.map(t=>t[0]).join(","));
    const {filas,...meta}=pagina(q);
    // La canasta compara todas las tiendas aunque el catálogo muestre solo algunas.
    return res.json({...meta,canalesSeccion:canalesSeccion.get(q.get("categoria")??""),portada:q.get("portada")==="1"?portada:undefined,tiendas,activas,categorias,muestra,filas:filas.map(({ofertas,completas,diferencia})=>({
      completas,diferencia,visibles:ofertas.map(Boolean)
    }))});
  }catch(e){registrarError(e);return res.sendStatus(503)}
});
app.get("/api/estado/precios",async(_req,res)=>{
  try{
    const ultima=await cliente?.db("canasta_biobio").collection("observaciones").findOne(
      {alcance:"web",sucursalId:null,precioCLP:{$gt:0},disponibilidad:"disponible"},{sort:{dia:-1,observadoEn:-1},projection:{observadoEn:fechaLocal},maxTimeMS:4000});
    const fecha=ultima?.["observadoEn"];
    const ok=typeof fecha==="string" && fecha>=diaChile(new Date(Date.now()-86400000)) && fecha<=diaChile(new Date());
    res.status(ok?200:503).json({ok,ultima:fecha??null});
  }catch(e){registrarError(e);res.status(503).json({ok:false})}
});
app.get("/api/historial/:origen/:id", async (req, res) => {
  const esWeb = tiendas.some(([o])=>o===req.params.origen && o.endsWith("-web"));
  if (!esWeb || !/^[a-f0-9]{24}$/i.test(req.params.id)) {
    res.status(400).json({error: "Producto o supermercado inválido"});
    return;
  }
  try {
    if (!cliente) throw new Error("Falta la conexión");
    const productoId = new ObjectId(req.params.id);
    if (!await cliente.db("canasta_biobio").collection("productos").findOne({ _id: productoId, cadena: web(req.params.origen) }, { projection: { _id: 1 } })) {
      res.json([]);
      return;
    }
    const puntos = await cliente.db("canasta_biobio").collection("observaciones")
      .aggregate([
        {$match:{productoId,sucursalId:null,alcance:"web"}},
        ...porDia,
        {$match:{precio:{$gt:0},estado:"disponible"}},
        {$sort:{"_id.dia":1}},
        {$project:{_id:0,observadoEn:"$_id.dia",precioCLP:"$precio"}}
      ]).toArray();
    res.json(puntos);
  } catch (error) {
    registrarError(error);
    res.status(503).json({error: "Historial no disponible"});
  }
});
app.get("/pdf-lib.js", (_req,res) => res.sendFile(fileURLToPath(new URL("../node_modules/pdf-lib/dist/pdf-lib.esm.min.js", import.meta.url))));
app.get("/chart.js", (_req,res) => res.set("Cache-Control","public, max-age=86400").sendFile(fileURLToPath(new URL("../node_modules/chart.js/dist/chart.umd.js", import.meta.url))));
app.get(["/cervezas","/bebidas",...frescos.map(c=>"/"+c)], (_req,res)=>res.sendFile(fileURLToPath(new URL("../public/index.html",import.meta.url))));
app.get("/catalogo.html",(req,res)=>{
  const antiguo=req.query["origen"];
  const origen=antiguo==="web"||antiguo==="hualpen"?"jumbo-web":antiguo==="collao"?"santa-isabel-web":antiguo;
  const q=new URLSearchParams({catalogo:"1"});
  if(typeof origen==="string" && fuentes.some(o=>o===origen))q.set("tiendas",origen);
  res.redirect(302,"/?"+q);
});
const sitio="https://canasta-biobio.onrender.com";
app.get("/robots.txt",(_req,res)=>res.type("text").send("User-agent: *\nAllow: /\nDisallow: /monitor/\nDisallow: /api/\nSitemap: "+sitio+"/sitemap.xml\n"));
app.get("/sitemap.xml",(_req,res)=>{
  const rutas=["/","/?catalogo=1","/sucursales.html","/ranking.html","/mayorista","/referencia.html","/proyecto.html","/cervezas","/bebidas",...frescos.map(c=>"/"+c)];
  res.type("application/xml").send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+rutas.map(r=>"<url><loc>"+sitio+r+"</loc></url>").join("")+"</urlset>");
});
// Render solo puede leer la configuración cifrada. No expone altas ni cambios.
if(cliente && process.env.RENDER==="true"){
  const config=cliente.db("canasta_biobio").collection<Configuracion>("monitor_privado");
  app.use("/monitor",limitar(90),monitorMovil(()=>config.findOne({_id:"propietario"}),panelPrivado(cliente)));
}
app.use(["/interno","/monitor","/monitor-local","/datos","/api/monitor","/panel.js","/panel.css"],(_req,res)=>{res.sendStatus(404)});
app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url))));
app.use(((err, _req, res, next)=>{
  if(res.headersSent)return next(err);
  res.sendStatus(err instanceof URIError ? 400 : 500);
}) as express.ErrorRequestHandler);
// Render mantiene la instancia anterior durante el despliegue hasta que
// esta escucha. Nunca declarar lista una instancia sin catálogo válido.
if(cliente && process.env.RENDER==="true"){
  await datos();
}
// Mantener también la vista previa local lista después de pausas entre pruebas.
if(cliente && (process.env.RENDER==="true" || process.env.SOLO_LOCAL==="1")){
  setInterval(()=>{void datos().catch(registrarError)},300_000).unref();
}
const servidor=app.listen(port, (process.env["MUESTRA_LOCAL"]==="1"||process.env["SOLO_LOCAL"]==="1") ? "127.0.0.1" : "0.0.0.0", ()=>{
  if(cliente)void datos().catch(registrarError);
  const direccion=servidor.address();
  if(direccion && typeof direccion!=="string")console.log("Canasta Biobío disponible en http://localhost:"+direccion.port);
});

import {createHash,randomUUID} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from "node:fs";
import {join} from "node:path";
import type {MongoClient,ObjectId} from "mongodb";
import express from "express";
import {diaChile} from "./dia.js";
import {diasAntes} from "./detector.js";
import {type Oferta,contradiceFormato,formatoProducto} from "./catalogo.js";
import {claveProducto,sinMedidaRepetida} from "./emparejar.js";

type Ficha=Pick<Oferta,"id"|"nombre"|"marca"|"url"|"imagen"|"grupoCatalogo">;
type Lectura={dia:string;precio:number|null;estado:string;categoria:string};
type Decision="aprobado"|"rechazado";
type Registro={estado:Decision;fecha:string};
type Libro=Record<string,Registro>;
type Documento={_id:string;revision:number;libro:Libro};
let nube:Documento|undefined;
export function almacen(cliente:MongoClient){
  const coleccion=cliente.db("canasta_revisiones").collection<Documento>("duplicados");
  const clave={_id:"propietario"};
  function validar(doc:Documento|null){
    if(!doc||!Number.isSafeInteger(doc.revision)||!doc.libro||Array.isArray(doc.libro)||
      typeof doc.libro!=="object"||Object.entries(doc.libro).some(([id,v])=>
        !/^[a-f0-9]{64}$/.test(id)||!["aprobado","rechazado"].includes(v.estado)||
        typeof v.fecha!=="string"||new Date(v.fecha).toISOString()!==v.fecha))throw Error("Revisiones inválidas");
    return doc;
  }
  return {
    async iniciar(){
      await coleccion.updateOne(clave,{$setOnInsert:{revision:0,libro:{}}},{upsert:true,writeConcern:{w:"majority"}});
      return validar(await coleccion.findOne(clave));
    },
    async leer(){return validar(await coleccion.findOne(clave))},
    async guardar(revision:number,libro:Libro){
      const doc=await coleccion.findOneAndUpdate({...clave,revision},{$set:{libro},$inc:{revision:1}},
        {returnDocument:"after",writeConcern:{w:"majority"}});
      return doc?validar(doc):null;
    }
  };
}

function adoptar(doc:Documento){
  if(!nube||doc.revision>=nube.revision)nube=doc;
}
export async function sincronizar(cliente:MongoClient){
  const base=almacen(cliente);
  adoptar(await (nube?base.leer():base.iniciar()));
}
const carpeta=process.env.LOCALAPPDATA?join(process.env.LOCALAPPDATA,"CanastaBiobio","revisiones"):".revisiones";
const archivo=join(carpeta,"duplicados.json");
const firma=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function decisiones():Libro{
  if(process.env.RENDER)return nube?.libro??{};
  if(!existsSync(archivo))return {};
  return JSON.parse(readFileSync(archivo,"utf8"));
}
function guardar(libro:Libro){
  if(process.env.RENDER)throw Error("Solo vista local");
  mkdirSync(carpeta,{recursive:true,mode:0o700});
  const temporal=archivo+"."+randomUUID();
  writeFileSync(temporal,JSON.stringify(libro),{flag:"wx",mode:0o600});
  renameSync(temporal,archivo);
}
const texto=(x:string)=>x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ");

// La clave depende de todos los miembros, su identidad y la imagen. Una nueva
// presentación o un cambio de nombre vuelve a requerir revisión.
export function candidatos(fichas:Ficha[]){
  const indice=new Map<string,Ficha[]>();
  for(const p of fichas){
    if(!p.marca||!p.nombre||!p.url)continue;
    const clave=texto(p.marca)+"|"+texto(p.nombre);
    const lista=indice.get(clave);
    if(lista)lista.push(p);else indice.set(clave,[p]);
  }
  // Mantener intactas las revisiones de títulos exactos. Proponer también
  // fichas sueltas con el mismo contenido y marca para revisión manual.
  const equivalentes=new Map<string,Ficha[]>();
  for(const lista of indice.values()){
    if(lista.length!==1)continue;
    const p=lista[0]!;
    const formato=formatoProducto(sinMedidaRepetida(p.nombre));
    if(!formato||p.grupoCatalogo||contradiceFormato(p.url,formato))continue;
    const clave=claveProducto({...p,categoria:"revision"},formato,undefined,true);
    if(!clave)continue;
    const otras=equivalentes.get(clave.id)??[];
    otras.push(p);
    equivalentes.set(clave.id,otras);
  }
  return [...indice.values(),...equivalentes.values()].filter(l=>l.length>1&&!l.some(p=>p.grupoCatalogo)).map(lista=>{
    lista.sort((a,b)=>a.id.localeCompare(b.id));
    const id=firma(lista.map(p=>[p.id,p.marca,p.nombre,p.url,p.imagen]));
    return {id,lista};
  });
}

export function evaluar(lista:Ficha[],hist:Map<string,Lectura[]>,hoy:string){
  const series=lista.map(p=>hist.get(p.id)??[]);
  const ultimas=series.map(s=>s[0]);
  const primera=ultimas[0];
  const comunes=(series[0]??[]).filter(l=>series.every(s=>s.some(x=>x.dia===l.dia)));
  const iguales=comunes.filter(l=>l.estado==="disponible"&&Number(l.precio)>0&&series.every(s=>s.some(x=>x.dia===l.dia&&x.precio===l.precio&&x.estado===l.estado)));
  let bloqueo="";
  if(!primera||primera.dia>hoy||primera.dia<diasAntes(hoy,1)||ultimas.some(x=>!x||x.dia!==primera.dia))bloqueo="Faltan lecturas recientes del mismo día";
  else if(ultimas.some(x=>x?.categoria!==primera.categoria))bloqueo="Categorías distintas";
  else if(primera.estado!=="disponible"||!primera.precio||ultimas.some(x=>x?.estado!==primera.estado||x.precio!==primera.precio))bloqueo="Precio o disponibilidad diferente";
  else if(!/\d+\s*(?:kg|grs?|g|cc|ml|lts?|l|un|unidades)\b/i.test(texto(lista[0]!.nombre)))bloqueo="Formato sin confirmar";
  return {bloqueo,dias:comunes.length,iguales:iguales.length,ultimas};
}

export function aplicarRevision(productos:Oferta[],libro:Libro){
  if(!Object.values(libro).some(r=>r.estado==="aprobado"))return productos;
  const aprobados=new Map<string,{clave:string;tituloComun:string}>();
  for(const {id,lista} of candidatos(productos)){
    if(libro[id]?.estado==="aprobado")for(const p of lista)aprobados.set(p.id,{clave:id,tituloComun:texto(lista[0]!.nombre)});
  }
  return productos.map(p=>{
    const clave=aprobados.get(p.id);
    return clave&&p.marca?{...p,grupoCatalogo:{...clave,marca:p.marca,nombre:p.nombre}}:p;
  });
}

const canales=["jumbo","santa-isabel","unimarc","acuenta","alvi"];
async function detectar(cliente:MongoClient){
  const db=cliente.db("canasta_biobio"),hoy=diaChile(new Date());
  const tiendas=new Map<string,Ficha[]>(),ids=new Map<string,ObjectId>();
  const campos={nombre:1,marca:1,url:1,imagen:1,cadena:1,grupoCatalogo:1};
  for await(const p of db.collection<Omit<Ficha,"id">&{cadena:string}>("productos").find({cadena:{$in:canales}},{projection:campos,batchSize:5000})){
    const {_id,cadena,...datos}=p,id=String(_id);
    ids.set(id,_id);
    if(!tiendas.has(cadena))tiendas.set(cadena,[]);
    tiendas.get(cadena)!.push({...datos,id});
  }
  const grupos=[...tiendas].flatMap(([cadena,ps])=>candidatos(ps).map(g=>({...g,cadena})));
  const hist=new Map<string,Lectura[]>();
  const productos=grupos.flatMap(g=>g.lista.map(p=>ids.get(p.id)!));
  for await(const x of db.collection<{productoId:ObjectId;dia:string;precioCLP:number|null;disponibilidad:string;categoria:string}>("observaciones")
    .find({productoId:{$in:productos},alcance:"web",sucursalId:null,dia:{$gte:diasAntes(hoy,6),$lte:hoy}},
      {projection:{productoId:1,dia:1,precioCLP:1,disponibilidad:1,categoria:1},batchSize:3000})){
    const id=String(x.productoId);
    if(!hist.has(id))hist.set(id,[]);
    hist.get(id)!.push({dia:x.dia,precio:x.precioCLP,estado:x.disponibilidad,categoria:x.categoria});
  }
  for(const serie of hist.values())serie.sort((a,b)=>b.dia.localeCompare(a.dia));
  return grupos.map(({id,lista,cadena})=>{
    const {ultimas,...info}=evaluar(lista,hist,hoy);
    const fichas=lista.map((p,i)=>({...p,lectura:ultimas[i]??null}));
    return {id,cadena,...info,fichas,version:firma([id,info,ultimas])};
  }).sort((a,b)=>Number(!!a.bloqueo)-Number(!!b.bloqueo)||b.iguales-a.iguales||a.id.localeCompare(b.id));
}

export function revisionPrivada(cliente:MongoClient){
  const r=express.Router();
  let carga:ReturnType<typeof detectar>|undefined,vence=0,dia="";
  function escanear(){
    if(!carga||Date.now()>vence||dia!==diaChile(new Date())){
      dia=diaChile(new Date());
      vence=Date.now()+180000;
      carga=detectar(cliente).catch(e=>{carga=undefined;throw e});
    }
    return carga;
  }
  r.get("/",async(req,res)=>{
    try{
      if(req.query["actualizar"]==="1")vence=0;
      const grupos=await escanear();
      if(process.env.RENDER&&nube)await sincronizar(cliente);
      const libro=decisiones();
      res.json({local:!process.env.RENDER,editable:!process.env.RENDER||!!nube,grupos:grupos.map(g=>({...g,revision:libro[g.id]??null}))});
    }catch{res.sendStatus(503)}
  });
  r.post("/",express.json({limit:"1kb"}),async(req,res)=>{
    if((process.env.RENDER&&!nube)||req.get("X-Revision")!=="1"||!req.is("application/json"))return res.sendStatus(403);
    const {id,version,estado,anterior}=req.body??{};
    if(typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)||!["aprobado","rechazado","pendiente"].includes(estado))return res.sendStatus(400);
    try{
      const g=(await escanear()).find(x=>x.id===id);
      const actual=process.env.RENDER?await almacen(cliente).leer():null;
      const libro={...(actual?.libro??decisiones())};
      if(!g||g.version!==version||(libro[id]?.fecha??null)!==anterior)return res.sendStatus(409);
      if(estado==="aprobado"&&g.bloqueo)return res.sendStatus(422);
      if(estado==="pendiente")delete libro[id];
      else libro[id]={estado,fecha:new Date().toISOString()};
      if(actual){
        const doc=await almacen(cliente).guardar(actual.revision,libro);
        if(!doc)return res.sendStatus(409);
        adoptar(doc);
      }else guardar(libro);
      res.json({revision:libro[id]??null});
    }catch{res.sendStatus(503)}
  });
  return r;
}

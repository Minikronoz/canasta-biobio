import {once} from "node:events";
import {chromium} from "playwright";
import {sesionPrivada} from "./monitor-sesion.js";
import express from "express";
import {MongoClient,type ObjectId} from "mongodb";
import {fileURLToPath} from "node:url";
import {diaChile} from "./dia.js";
import {diasAntes} from "./detector.js";
import {origen,resumen,type Tarea,type Lote} from "./monitor.js";

if(process.env.RENDER || !process.env.MONGODB_URI)throw Error("Solo disponible localmente con MongoDB configurado");
const cliente=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});
const port=3598;
const app=express();
app.disable("x-powered-by");
const sesion=sesionPrivada(port);
app.use(sesion.proteger);
async function atlas(hoy:string){
  const desde=diasAntes(hoy,7);
  const datos=await cliente.db("canasta_biobio").collection("observaciones").aggregate<{
    _id:{dia:string;id:ObjectId;categoria:string};fuente:string;total:number;precio:number;agotados:number
  }>([
  {$match:{alcance:"web",sucursalId:null,dia:{$gte:desde,$lte:hoy}}},
  {$group:{_id:{dia:"$dia",id:"$ejecucionId",categoria:"$categoria"},
    fuente:{$first:"$fuente"},total:{$sum:1},
    precio:{$sum:{$cond:[{$and:[{$eq:["$disponibilidad","disponible"]},{$isNumber:"$precioCLP"},{$gt:["$precioCLP",0]}]},1,0]}},
    agotados:{$sum:{$cond:[{$eq:["$disponibilidad","agotado"]},1,0]}}
  }}
],{maxTimeMS:20000}).toArray();
  const lotes:Lote[]=[];
  for(const {_id,fuente,total,precio,agotados} of datos){
    const tienda=origen(fuente,_id.categoria);
    if(tienda)lotes.push({...tienda,dia:_id.dia,hora:_id.id?.getTimestamp?.().getTime()??0,total,precio,agotados});
  }
  return lotes;
}
async function github<T>(ruta:string):Promise<T>{
  const r=await fetch("https://api.github.com/repos/Minikronoz/canasta-biobio/"+ruta,{signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error("GitHub no disponible");
  return await r.json() as T;
}
type Job={name:string;id:number;steps:{name:string;started_at:string;completed_at:string|null;conclusion:string|null;status:string}[]};
async function acciones(dia:string){
  const {workflow_runs}=await github<{workflow_runs:{id:number;created_at:string;event:string}[]}>("actions/workflows/precios.yml/runs?branch=main&per_page=50");
  for(const r of workflow_runs.filter(x=>["schedule","workflow_dispatch"].includes(x.event)&&diaChile(new Date(x.created_at))===dia).slice(0,5)){
    const {jobs}=await github<{jobs:Job[]}>("actions/runs/"+r.id+"/jobs");
    const tareas:Tarea[]=[];
    for(const j of jobs){
      const cadena=j.name.match(/^precios \(([a-z]+)\)$/)?.[1];
      const paso=j.steps?.find(s=>s.name==="Actualizar historial en Atlas");
      if(!cadena||!paso||paso.conclusion==="skipped"||!paso.started_at)continue;
      const inicio=Date.parse(paso.started_at);
      const segundos=paso.completed_at?Math.round((Date.parse(paso.completed_at)-inicio)/1000):null;
      const estado=paso.conclusion??"en curso";
      const fallos:string[]=[];
      if(estado==="failure"){
        const notas=await github<{message:string}[]>("check-runs/"+j.id+"/annotations?per_page=100").catch(()=>[]);
        for(const nota of notas){
          const cat=nota.message.match(/^(?:Falló|Acceso pendiente en) ([a-z]+)\b/)?.[1];
          if(cat)fallos.push(cat);
        }
      }
      tareas.push({cadena,inicio,segundos,estado,fallos,run:r.id});
    }
    if(tareas.length)return tareas;
  }
  return [];
}
const cache=new Map<string,{fin:number;valor:Promise<Tarea[]|null>}>();
function trabajos(dia:string){
  const x=cache.get(dia);
  if(x&&x.fin>Date.now())return x.valor;
  const valor=acciones(dia).catch(()=>null);
  cache.set(dia,{fin:Date.now()+180000,valor});
  return valor;
}
let datos: {hoy:string;fin:number;valor:Promise<Lote[]>}|undefined;
app.get("/datos",async(req,res)=>{
  const hoy=diaChile(new Date()),dia=req.query["dia"]??hoy;
  const dias=Array.from({length:7},(_,i)=>diasAntes(hoy,i));
  if(typeof dia!=="string"||!dias.includes(dia))return res.sendStatus(400);
  try{
    if(!datos||datos.hoy!==hoy||datos.fin<Date.now())datos={hoy,fin:Date.now()+30000,valor:atlas(hoy)};
    const [lotes,tareas]=await Promise.all([datos.valor,trabajos(dia)]);
    const tiendas=resumen(lotes,dia,tareas??[]);
    const serie=dias.slice().reverse().map(fecha=>({fecha,total:lotes.filter(l=>l.dia===fecha).reduce((s,l)=>s+l.total,0)}));
    res.json({dias,dia,tiendas,serie,github:tareas===null?"error":tareas.length?"ok":"sin datos",lectura:datos.fin-30000});
  }catch{datos=undefined;res.status(503).json({error:"No se pudo leer Atlas"})}
});
app.use(express.static(fileURLToPath(new URL("../interno/",import.meta.url))));
// La sesión de Chrome solo acredita el origen de bucle local. La clave no
// aparece en el enlace, el historial, los argumentos ni la salida de terminal.
const verificar=process.argv.includes("--verificar");
const servidor=app.listen(port,"127.0.0.1");
await once(servidor,"listening");
try{
  const navegador=await chromium.launch({channel:"chrome",headless:verificar});
  try{
    if(verificar){
      for(const ruta of ["/","/panel.js","/datos"]){
        if((await fetch(sesion.origin+ruta)).status!==401)throw Error("Ruta sin protección");
      }
    }
    const contexto=await navegador.newContext({httpCredentials:sesion.httpCredentials,serviceWorkers:"block",viewport:null});
    const pagina=await contexto.newPage();
    const cierre=new Promise<void>(resolver=>pagina.once("close",()=>resolver()));
    await pagina.goto(sesion.origin);
    if(verificar){
      await pagina.waitForSelector("#filas tr");
      if(await pagina.locator("#filas tr").count()!==5)throw Error("Faltan tiendas");
      await pagina.click(".jumbo");
      await pagina.waitForSelector("#detalle[open]");
      console.log("Acceso privado, cinco tiendas y detalle verificados.");
    }else{
      console.log("Panel privado abierto. Cierra su pestaña para terminar la sesión.");
      await cierre;
    }
  }finally{await navegador.close()}
}finally{
  servidor.close();
  await cliente.close();
}

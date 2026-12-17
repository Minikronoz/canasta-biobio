import express from "express";
import {revisionPrivada} from "./duplicados.js";
import type {MongoClient,ObjectId} from "mongodb";
import {fileURLToPath} from "node:url";
import {horario,turnosDelDia} from "./calidad.js";
import {fechaLocal,diaChile} from "./dia.js";
import {diasAntes} from "./detector.js";
import {registros,estadoCargas} from "./turnos.js";
import {origen,resumen,mover,type Traslados,type Tarea,type Lote} from "./monitor.js";

// Montar exclusivamente después del control de acceso.
export function panelPrivado(cliente:MongoClient){
  const router=express.Router();
  router.use("/duplicados",revisionPrivada(cliente));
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
  async function movimientos(dia:string){
    const ayer=diasAntes(dia,1),m:Traslados=new Map();
    type Posicion={fuente:string;categoria:string};
    const cursor=cliente.db("canasta_biobio").collection("observaciones").aggregate<{
      _id:{antes:Posicion;ahora:Posicion};total:number
    }>([
      {$match:{alcance:"web",sucursalId:null,dia:{$in:[ayer,dia]}}},
      {$group:{_id:"$productoId",antes:{$max:{$cond:[{$eq:["$dia",ayer]},{fuente:"$fuente",categoria:"$categoria"},null]}},
        ahora:{$max:{$cond:[{$eq:["$dia",dia]},{fuente:"$fuente",categoria:"$categoria"},null]}}}},
      {$match:{antes:{$ne:null},ahora:{$ne:null},$expr:{$ne:["$antes","$ahora"]}}},
      {$group:{_id:{antes:"$antes",ahora:"$ahora"},total:{$sum:1}}}
    ],{maxTimeMS:15000});
    for await(const {_id:{antes,ahora},total} of cursor)
      mover(m,origen(antes.fuente,antes.categoria),origen(ahora.fuente,ahora.categoria),total);
    return m;
  }
  let traslados:{dia:string;fin:number;valor:Promise<Traslados|null>}|undefined;
  function cambios(dia:string){
    if(!traslados||traslados.dia!==dia||traslados.fin<Date.now())
      traslados={dia,fin:Date.now()+180000,valor:movimientos(dia).catch(()=>null)};
    return traslados.valor;
  }
  async function calidad(dia:string){
    const db=cliente.db("canasta_biobio");
    const faltantes=await db.collection("productos").find({marca:{$in:[null,""]}},{projection:{_id:1}}).toArray();
    const grupos=await db.collection("observaciones").aggregate<{
      _id:string;anteriores:number;sinMarca:number;invalidos:number
    }>([
      {$match:{alcance:"web",sucursalId:null}},
      {$set:{fecha:fechaLocal}},
      {$match:{fecha:{$lte:dia}}},
      {$group:{_id:"$productoId",ultima:{$top:{sortBy:{fecha:-1,dia:-1,observadoEn:-1,_id:-1},
        output:{fecha:"$fecha",estado:"$disponibilidad",precio:"$precioCLP",fuente:"$fuente"}}}}},
      {$match:{"ultima.estado":"disponible"}},
      {$group:{_id:{$arrayElemAt:[{$split:["$ultima.fuente","/"]},2]},
        anteriores:{$sum:{$cond:[{$and:[{$lt:["$ultima.fecha",dia]},{$isNumber:"$ultima.precio"},{$gt:["$ultima.precio",0]}]},1,0]}},
        sinMarca:{$sum:{$cond:[{$and:[{$eq:["$ultima.fecha",dia]},{$in:["$_id",faltantes.map(p=>p._id)]}]},1,0]}},
        invalidos:{$sum:{$cond:[{$and:[{$eq:["$ultima.fecha",dia]},{$or:[{$not:[{$isNumber:"$ultima.precio"}]},{$lte:["$ultima.precio",0]}]}]},1,0]}}
      }}
    ],{maxTimeMS:20000}).toArray();
    return new Map(grupos.map(g=>[g._id,g]));
  }
  const revisiones=new Map<string,{vence:number;valor:ReturnType<typeof calidad>}>();
  function revisar(dia:string){
    const previo=revisiones.get(dia);
    if(previo&&previo.vence>Date.now())return previo.valor;
    for(const [k,v] of revisiones)if(v.vence<=Date.now())revisiones.delete(k);
    const valor=calidad(dia).catch(e=>{revisiones.delete(dia);throw e});
    revisiones.set(dia,{vence:Date.now()+180000,valor});
    return valor;
  }
  async function github<T>(ruta:string):Promise<T>{
    const r=await fetch("https://api.github.com/repos/Minikronoz/canasta-biobio/"+ruta,{signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error("GitHub no disponible");
    return await r.json() as T;
  }
  type Job={name:string;id:number;steps:{name:string;started_at:string;completed_at:string|null;conclusion:string|null;status:string}[]};
  async function acciones(dia:string){
    const {workflow_runs}=await github<{workflow_runs:{id:number;created_at:string;event:string;display_title:string;conclusion:string|null}[]}>("actions/workflows/precios.yml/runs?branch=main&per_page=100");
    const turnos=turnosDelDia(dia,workflow_runs).map(t=>{
      const b=workflow_runs.find(r=>r.event==="schedule"&&diaChile(new Date(r.created_at))===dia&&r.display_title==="Respaldo web "+t.prevista);
      return {...t,control:b?{id:b.id,estado:b.conclusion??"en curso"}:null};
    });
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
      if(tareas.length)return {tareas,turnos,manual:r.event==="workflow_dispatch"?horario(Date.parse(r.created_at)).hora:null};
    }
    return {tareas:[],turnos,manual:null};
  }
  const cache=new Map<string,{fin:number;valor:Promise<Awaited<ReturnType<typeof acciones>>|null>}>();
  function trabajos(dia:string){
    const x=cache.get(dia);
    if(x&&x.fin>Date.now())return x.valor;
    const valor=acciones(dia).catch(()=>null);
    cache.set(dia,{fin:Date.now()+180000,valor});
    return valor;
  }
  let datos: {hoy:string;fin:number;valor:Promise<Lote[]>}|undefined;
  router.get("/datos",async(req,res)=>{
    const hoy=diaChile(new Date()),dia=req.query["dia"]??hoy;
    const dias=Array.from({length:7},(_,i)=>diasAntes(hoy,i));
    if(typeof dia!=="string"||!dias.includes(dia))return res.sendStatus(400);
    try{
      if(!datos||datos.hoy!==hoy||datos.fin<Date.now())datos={hoy,fin:Date.now()+30000,valor:atlas(hoy)};
      const [lotes,registro,revision,mov,marcas]=await Promise.all([
        datos.valor,trabajos(dia),revisar(dia).catch(()=>null),cambios(dia),
        registros(cliente.db("canasta_biobio")).find({dia},{maxTimeMS:5000}).toArray().catch(()=>null)
      ]);
      const cargas=marcas?estadoCargas(dia,marcas):[];
      const ultima=cargas.filter(c=>c.verificadas).at(-1);
      const completas=ultima?new Set(marcas?.filter(m=>m.turno===ultima.turno).map(m=>m.tienda+"/"+m.categoria)):undefined;
      const tareas=registro?.tareas;
      const tiendas=resumen(lotes,dia,tareas??[],mov??new Map(),completas).map(t=>{
        const q=revision?.get("www."+t.id+".cl");
        const anteriores=q?.anteriores??0,sinMarca=q?.sinMarca??0,invalidos=q?.invalidos??0;
        return {...t,anteriores,sinMarca,invalidos,alerta:t.alerta||!!(invalidos||sinMarca||anteriores)};
      });
      const serie=dias.slice().reverse().map(fecha=>({fecha,total:lotes.filter(l=>l.dia===fecha).reduce((s,l)=>s+l.total,0)}));
      res.json({dias,dia,tiendas,serie,cargas,movimientos:!!mov,calidad:!!revision,turnos:registro?.turnos??[9,17].map(h=>({prevista:h===9?"09:00":"17:00",estado:"GitHub sin verificar",alerta:true})),manual:registro?.manual??null,github:!tareas?"error":tareas.length?"ok":"sin datos",lectura:datos.fin-30000});
    }catch{datos=undefined;res.status(503).json({error:"No se pudo leer Atlas"})}
  });
  router.use(express.static(fileURLToPath(new URL("../interno/",import.meta.url)),{cacheControl:false}));
  return router;
}

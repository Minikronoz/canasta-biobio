import {appendFileSync,readFileSync} from "node:fs";
import {MongoClient} from "mongodb";
import {coleccionBar,idsBar,validarBar,type Fuente} from "./bar-atlas.js";
import {diaChile} from "./dia.js";
import {ventana} from "./turnos.js";
import {verificarPerfil} from "./permisos.js";
const id=process.argv[2] as Fuente;
if(!idsBar.includes(id))throw Error("Fuente desconocida");
const ahora=new Date(),dia=diaChile(ahora),cron=process.env["CRON_PRECIOS"];
const v=cron?ventana(cron,ahora):null;
const turno=v?.turno??0;
const cliente=new MongoClient(process.env["MONGODB_URI"]!,{serverSelectionTimeoutMS:60000,family:4});
async function ejecutar(){
  await verificarPerfil(cliente,process.env["GITHUB_ACTIONS"]?"actions":"local");
  const c=coleccionBar(cliente.db("canasta_biobio"));
  const _id=id+":"+dia;
  const previo=await c.find({fuente:id}).sort({_id:-1}).limit(1).next();
  if(cron&&(!v||(previo?.dia===dia&&previo.turno>=turno))){
    console.log("Turno cubierto o fuera de horario");return;
  }
  if(process.argv.includes("--plan")){
    appendFileSync(process.env["GITHUB_OUTPUT"]!,"pendiente=si\n");return;
  }
  const {fuente,sucursal,captura,filas:entrada}=JSON.parse(readFileSync(".bar/"+id+".json","utf8"));
  const fecha=new Date(captura);
  if(id==="liquidos"&&sucursal!=="rengo-769")throw Error("Falta verificación de Rengo");
  if(fuente!==id||!Number.isFinite(+fecha)||diaChile(fecha)!==dia||+fecha>+ahora||+ahora-+fecha>1800000)throw Error("Captura no válida");
  const filas=validarBar(id,dia,entrada,previo?.filas.length);
  if(process.argv.includes("--prueba")){console.log("Validadas",filas.length);return}
  if(!process.argv.includes("--guardar"))throw Error("Falta indicación de escritura");
  // Un documento diario por fuente. Un reintento antiguo no puede pisar una captura más nueva.
  await c.updateOne({_id,captura:{$lte:fecha}},{$set:{fuente:id,sucursal,dia,turno:Math.max(turno,previo?.dia===dia?previo.turno:0),captura:fecha,filas}},{upsert:true});
  const guardado=await c.findOne({_id});
  if(!guardado||JSON.stringify(guardado.filas)!==JSON.stringify(filas))throw Error("Falló verificación de lectura");
  console.log(_id,filas.length,"precios verificados en Atlas");
}
try{await ejecutar()}catch(e){console.error("Error de carga",id,e instanceof Error&&e.name==="Error"?e.message.slice(0,100):"Revisar conexión o datos");process.exitCode=1}
finally{await cliente.close()}

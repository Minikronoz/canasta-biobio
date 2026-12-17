import {appendFileSync} from "node:fs";
import {MongoClient} from "mongodb";
import {plan,ventana,registros,pendientes} from "./turnos.js";
const tienda=process.argv[2]??"",cron=process.env["CRON_PRECIOS"];
if(!Object.hasOwn(plan,tienda))throw Error("Tienda no válida");
const turno=cron?ventana(cron,new Date()):null;
let lista=plan[tienda]!;
if(cron&&!turno){
  console.warn("::warning::Turno fuera de ventana. No se reemplazarán precios de otro turno.");
  lista=[];
}
if(turno){
  const cliente=new MongoClient(process.env["MONGODB_URI"]!,{serverSelectionTimeoutMS:15000});
  try{
    const {dia,turno:hora}=turno;
    const marcas=await registros(cliente.db("canasta_biobio")).find({dia,turno:hora,tienda}).toArray();
    lista=pendientes(tienda,marcas,dia,hora);
  }finally{await cliente.close()}
}
const mensaje=tienda+" · "+lista.length+" de "+plan[tienda]!.length+" categorías pendientes";
console.log(mensaje);
appendFileSync(process.env["GITHUB_STEP_SUMMARY"]!,mensaje+"\n");
appendFileSync(process.env["GITHUB_OUTPUT"]!,"dia="+(turno?.dia??"")+"\npasillos="+lista.join(" ")+"\n");

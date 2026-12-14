import {MongoClient} from "mongodb";
import {spawn} from "node:child_process";
import {appendFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {diaChile} from "./dia.js";
import {verificarPerfil} from "./permisos.js";

const categorias=["despensa","lacteos","carnes","bebidas","limpieza","congelados","quesos","cecinas"];
const dia=diaChile(new Date());
const prueba=process.argv.includes("--prueba");
const carpeta=join(process.env.LOCALAPPDATA??"logs","CanastaBiobio");
mkdirSync(carpeta,{recursive:true});
function informar(mensaje:string){
  console.log(mensaje);
  appendFileSync(join(carpeta,"retiro-"+dia.slice(0,7)+".log"),new Date().toISOString()+" "+mensaje+"\n");
}
async function importar(local:string,categoria:string){
  return new Promise<number>((resolve,reject)=>{
    const proceso=spawn(process.execPath,["--import","tsx","src/importar-despensa.ts","--"+local,"todas","--categoria="+categoria],
      {stdio:"inherit",windowsHide:true,timeout:1500000});
    proceso.once("error",reject);
    proceso.once("close",codigo=>resolve(codigo??1));
  });
}
async function ejecutar(){
  if(!process.env.MONGODB_URI)throw Error();
  const cliente=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:30000});
  try{
    await verificarPerfil(cliente,"local");
    const registros=cliente.db("canasta_biobio").collection("observaciones");
    let errores=0;
    for(const [local,sucursalId] of [["hualpen","jumbo-hualpen"],["collao","santa-isabel-collao"]] as const){
      for(const categoria of categorias){
        if(diaChile(new Date())!==dia)throw Error("Fin del día");
        // Cada categoría se confirma mediante una transacción de guardarDespensa.
        const existe=await registros.findOne({dia,sucursalId,alcance:"sucursal",categoria,disponibilidad:"disponible",precioCLP:{$gt:0}},{projection:{_id:1}});
        if(existe){informar(local+" "+categoria+" ya disponible");continue}
        if(prueba){informar(local+" "+categoria+" pendiente");continue}
        const estado=await importar(local,categoria);
        informar(local+" "+categoria+" resultado "+estado);
        if(estado!==0)errores++;
        if(estado===42)break;
      }
    }
    if(errores)process.exitCode=1;
  }finally{await cliente.close()}
}
ejecutar().catch(()=>{informar("No se completó la comprobación local. Revisar la conexión, permisos o fecha.");process.exitCode=1});

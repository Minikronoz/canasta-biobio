import {chromium} from "playwright";
import {MongoClient} from "mongodb";
import QRCode from "qrcode";
import {crearAcceso,sitioMonitor,type Configuracion} from "./monitor-claves.js";
import {verificarPerfil} from "./permisos.js";

async function preparar(){
  if(process.env.RENDER||!process.env.MONGODB_URI)throw Error("Configuración local requerida");
  const db=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:12000});
  try{
    await verificarPerfil(db,"local");
    const coleccion=db.db("canasta_biobio").collection<Configuracion>("monitor_privado");
    const actual=await coleccion.findOne({_id:"propietario"});
    if(process.argv.includes("--revocar")){
      await coleccion.deleteOne({_id:"propietario"});
      console.log("Acceso móvil revocado.");
      return;
    }
    if(actual&&!process.argv.includes("--renovar")){
      console.log("Ya existe una vinculación. Para sustituirla usa npm run monitor:vincular -- --renovar");
      return;
    }
    const b=await chromium.launch({channel:"chrome",headless:false});
    try{
      const p=await b.newPage({viewport:null});
      const {config,enlace,uri}=crearAcceso();
      const qr=(texto:string)=>QRCode.toDataURL(texto,{width:340,margin:4,errorCorrectionLevel:"M"});
      const a=await qr(uri),c=await qr(sitioMonitor+"/monitor/entrar#"+enlace);
      const hasta=new Date(config.vence).toLocaleTimeString("es-CL",{timeZone:"America/Santiago"});
      const cierre=new Promise<void>(resolver=>p.once("close",()=>resolver()));
      await p.setContent('<html lang="es"><meta charset="utf-8"><title>Vincular celular · Canasta Biobío</title><style>body{margin:4vh auto;width:min(94%,860px);background:#f4f7f5;color:#123e35;font:17px/1.45 system-ui}main{display:flex;gap:16px}section{background:white;border-radius:16px;flex:1;padding:16px;text-align:center}img{width:min(100%,340px)}h2{font-size:20px}b{color:#974e18}</style><h1>Vincula tu celular</h1><p>Canasta Biobío · Enlace válido hasta las '+hasta+' de Chile. <b>No compartas estos códigos ni guardes capturas.</b></p><main><section><h2>1. App de autenticación</h2>Agrega una cuenta escaneando este QR con tu autenticador.<br><img src="'+a+'"></section><section><h2>2. Cámara del celular</h2>Escanea este QR con la cámara, abre tu navegador habitual e ingresa los seis dígitos.<br><img src="'+c+'"></section></main><p>Cierra esta ventana después de entrar. Guarda como favorito https://canasta-biobio.onrender.com/monitor/</p></html>');
      if(actual){
        const r=await coleccion.replaceOne({_id:"propietario",version:actual.version},config);
        if(!r.matchedCount)throw Error("Cambio concurrente");
      }else await coleccion.insertOne(config);
      console.log("Configuración cifrada guardada. Ventana privada abierta hasta las",hasta);
      await Promise.race([cierre,new Promise<void>(resolve=>setTimeout(resolve,Math.max(0,config.vence-Date.now())).unref())]);
    }finally{await b.close()}
  }finally{await db.close()}
}
preparar().catch(()=>{console.error("No se pudo completar la vinculación. Comprueba Chrome y el acceso local a Atlas.");process.exitCode=1});

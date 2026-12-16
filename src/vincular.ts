import {chromium} from "playwright";
import {MongoClient} from "mongodb";
import QRCode from "qrcode";
import {crearAcceso,nuevoAutenticador,claveValida,type Configuracion} from "./monitor-claves.js";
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
    if(actual?.sal&&!process.argv.includes("--renovar")){
      console.log("Ya existe una vinculación. Para sustituirla usa npm run monitor:vincular -- --renovar");
      return;
    }
    const b=await chromium.launch({channel:"chrome",headless:false});
    try{
      const p=await b.newPage({viewport:null});
      await p.context().setOffline(true);
      const totp=nuevoAutenticador();
      totp.label="Monitor personal";
      const qr=await QRCode.toDataURL(totp.toString(),{width:300,margin:4,errorCorrectionLevel:"M"});
      const cierre=new Promise<void>(resolve=>p.once("close",()=>resolve()));
      await p.setContent(`<!doctype html><html lang="es"><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'">
      <title>Configurar monitor privado</title>
      <style>body{margin:6vh auto;width:min(94%,830px);background:#f4f7f5;color:#123e35;font:16px/1.45 system-ui}
      main{display:flex;flex-wrap:wrap;gap:20px}section,form{background:white;border-radius:16px;flex:1;padding:22px}
      img{display:block;margin:auto;max-width:100%}h2{font-size:19px}label{display:block;font-weight:600}
      input,button{box-sizing:border-box;display:block;width:100%;padding:11px;border-radius:9px;font:inherit;margin:5px 0 15px;border:1px solid #90b4a5}
      button{background:#125646;color:white;cursor:pointer}#aviso{color:#99351c}</style>
      <h1>Canasta Biobío · Acceso privado</h1>
      <p>Configuración local · No compartas el QR ni guardes capturas. La ventana vence en 15 minutos.</p>
      <main><section><h2>1. Escanea el nuevo QR</h2>Agrega esta cuenta en tu autenticador. Usa la entrada nueva, «Monitor personal».<img src="${qr}"></section>
      <form><h2>2. Crea tu contraseña</h2>Usa una frase única de al menos 15 caracteres. Guárdala en tu gestor de contraseñas.
      <label>Contraseña<input id="clave" type="password" autocomplete="new-password" required maxlength="128"></label>
      <label>Repite la contraseña<input id="repite" type="password" autocomplete="new-password" required maxlength="128"></label>
      <label>Código de la entrada nueva<input id="codigo" autocomplete="off" pattern="[0-9]{6}" required maxlength="6"></label>
      <button>Activar acceso</button><p id="aviso" role="status"></p></form></main></html>`);
      const activo=async()=>{
        return await new Promise<void>((resolve,reject)=>{
          p.exposeFunction("activar",async(password:string,repite:string,codigo:string)=>{
            if(!claveValida(password))return "Usa al menos 15 caracteres sin contar espacios al inicio o al final.";
            if(password!==repite)return "Las contraseñas no coinciden.";
            if(totp.validate({token:codigo,window:1})===null)return "Comprueba la entrada nueva y prueba con el siguiente código.";
            try{
              const {config}=await crearAcceso(password,totp);
              if(actual){
                const r=await coleccion.replaceOne({_id:"propietario",version:actual.version},config);
                if(!r.matchedCount)return "La configuración cambió. Cierra la ventana y vuelve a empezar.";
              }else await coleccion.insertOne(config);
              console.log("Acceso activado. Configuración cifrada guardada.");
              resolve();
              return "";
            }catch{return "Error al guardar en Atlas. Vuelve a intentarlo."}
          }).then(()=>p.evaluate(`document.querySelector("form").onsubmit=async e=>{
            e.preventDefault();
            const $=s=>document.getElementById(s),b=document.querySelector("button");
            if(b.disabled)return;
            b.disabled=true;
            const mensaje=await window.activar($("clave").value,$("repite").value,$("codigo").value);
            if(mensaje){$("aviso").textContent=mensaje;$("codigo").value="";b.disabled=false;return}
            document.body.innerHTML="<h1>Acceso activado</h1><p>Abre https://canasta-biobio.onrender.com/monitor/ en tu navegador habitual e ingresa tu contraseña y un código nuevo. Ya puedes cerrar esta ventana.</p>";
          }`)).catch(reject);
        });
      };
      console.log("Configuración local abierta. Esperando confirmación en Chrome.");
      const timeout=new Promise<void>(resolve=>setTimeout(resolve,900000).unref());
      await Promise.race([activo(),cierre,timeout]);
      await Promise.race([cierre,timeout]);
    }finally{await b.close()}
  }finally{await db.close()}
}
preparar().catch(()=>{console.error("No se pudo completar la vinculación. Comprueba Chrome y el acceso local a Atlas.");process.exitCode=1});

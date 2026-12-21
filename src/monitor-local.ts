import {once} from "node:events";
import {chromium} from "playwright";
import {sesionPrivada} from "./monitor-sesion.js";
import express from "express";
import {MongoClient} from "mongodb";
import {panelPrivado} from "./monitor-datos.js";

if(process.env.RENDER || !process.env.MONGODB_URI)throw Error("Solo disponible localmente con MongoDB configurado");
const cliente=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});
const port=3598;
const app=express();
app.disable("x-powered-by");
const sesion=sesionPrivada(port);
app.use(sesion.proteger);
app.use(panelPrivado(cliente));
// La sesión de Chrome solo acredita el origen de bucle local. La clave no
// aparece en el enlace, el historial, los argumentos ni la salida de terminal.
const verificar=process.argv.includes("--verificar");
const servidor=app.listen(port,"127.0.0.1");
await once(servidor,"listening");
try{
  const navegador=await chromium.launch({channel:"chrome",headless:verificar});
  try{
    if(verificar){
      for(const ruta of ["/","/panel.js","/datos","/duplicados","/revision.js"]){
        if((await fetch(sesion.origin+ruta)).status!==401)throw Error("Ruta sin protección");
      }
    }
    const contexto=await navegador.newContext({httpCredentials:sesion.httpCredentials,serviceWorkers:"block",viewport:null});
    const pagina=await contexto.newPage();
    const cierre=new Promise<void>(resolver=>pagina.once("close",()=>resolver()));
    await pagina.goto(sesion.origin);
    if(process.argv.includes("--duplicados")){
      await pagina.click("#revisar");
      await pagina.waitForSelector("#cola h2",{timeout:60000});
      if(!verificar&&process.argv.includes("--catalogo-local")){
        const catalogo=await navegador.newPage({viewport:null});
        await catalogo.goto("http://127.0.0.1:3599/?catalogo=1",{waitUntil:"domcontentloaded"});
        await pagina.bringToFront();
      }
    }
    if(verificar){
      await pagina.waitForSelector("#filas tr");
      if(await pagina.locator("#filas tr").count()!==5)throw Error("Faltan tiendas");
      await pagina.waitForSelector("#calidad h2");
      const calidad=await pagina.locator("#calidad").innerText();
      if(!/09:(00|07)/.test(calidad)||!/17:(00|07)/.test(calidad))throw Error("Falta un turno en el monitor");
      console.log(calidad);
      await pagina.click(".jumbo");
      await pagina.waitForSelector("#detalle[open]");
      await pagina.click("#cerrar");
      await pagina.click("#revisar");
      await pagina.waitForSelector("#cola h2",{timeout:60000});
      console.log("Acceso privado, cinco tiendas, detalle y detector verificados.");
    }else{
      console.log("Panel privado abierto. Cierra su pestaña para terminar la sesión.");
      await cierre;
    }
  }finally{await navegador.close()}
}finally{
  servidor.close();
  await cliente.close();
}

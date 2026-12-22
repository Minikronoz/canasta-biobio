// Con un servidor local activo, ejecutar node pruebas/prioridad-movil.mjs http://127.0.0.1:3000
import {chromium} from "playwright";
import assert from "node:assert/strict";
const base=new URL(process.argv[2]||"http://127.0.0.1:3000").origin;
assert.ok(["localhost","127.0.0.1"].includes(new URL(base).hostname));
const browser=await chromium.launch({channel:"chrome"});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const p=await ctx.newPage(),errores=[];
  p.on("pageerror",e=>errores.push(e.message));
  await p.addInitScript(()=>{
    window.cambiarRed=(tipo,mbps,ms)=>{
      Object.defineProperties(navigator.connection,{
        effectiveType:{value:tipo,configurable:true},downlink:{value:mbps,configurable:true},
        rtt:{value:ms,configurable:true}
      });
      navigator.connection.dispatchEvent(new Event("change"));
    };
    window.cambiarRed("3g",0.4,400);
  });
  let descargas=0,soltar;
  const pausa=new Promise(resolve=>{soltar=resolve});
  await ctx.route("**/api/descarga",async r=>{
    if(++descargas===1){
      await pausa;
      await r.abort().catch(()=>{});
    }else await r.continue();
  });
  await p.goto(base+"/?catalogo=1",{waitUntil:"domcontentloaded"});
  await p.waitForSelector("#lista h2");
  await p.waitForTimeout(9500);
  assert.equal(descargas,0);
  await p.getByText(/en pausa por la conexión/).waitFor();
  const inicio=ctx.waitForEvent("request",{timeout:20000,predicate:r=>r.url()===base+"/api/descarga"});
  await p.evaluate(()=>window.cambiarRed("4g",10,50));
  await inicio;
  await p.fill("#buscar","arroz");
  await p.waitForFunction(()=>/arroz/i.test(document.querySelector("#lista h2")?.textContent));
  await p.getByText(/Guardado aplazado/).waitFor({timeout:5000});
  soltar();
  await p.press("#buscar","Escape");
  assert.equal(await p.evaluate(async()=>!!await caches.match("/ultimo-intento-copia")),false);
  await p.evaluate(()=>window.cambiarRed("3g",0.4,400));
  await p.click("#sin-red button:first-of-type");
  await p.waitForSelector("#sin-red button:nth-of-type(2)",{timeout:120000});
  assert.equal(descargas,2);
  assert.deepEqual(errores,[]);
  console.log("3G sin descarga, reactivación en 4G, prioridad al escribir y guardado manual correctos.");
}finally{await browser.close()}

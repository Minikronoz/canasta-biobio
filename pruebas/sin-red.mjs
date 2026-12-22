// Con el servidor local activo, ejecuta node pruebas/sin-red.mjs http://127.0.0.1:3000
import {chromium} from "playwright";
import assert from "node:assert/strict";
const base=new URL(process.argv[2]||"http://127.0.0.1:3000").origin;
assert.ok(["localhost","127.0.0.1"].includes(new URL(base).hostname));
const browser=await chromium.launch({channel:"chrome"});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  // No depender de la estimación de red de la máquina de pruebas.
  await ctx.addInitScript(()=>Object.defineProperties(navigator.connection,{
    effectiveType:{value:"4g",configurable:true},downlink:{value:10,configurable:true},
    rtt:{value:50,configurable:true}
  }));
  const errores=[];
  ctx.on("page",p=>p.on("pageerror",e=>errores.push(e.message)));
  let p=await ctx.newPage();
  let descargas=0;
  ctx.on("request",r=>{if(r.url()===base+"/api/descarga")descargas++});
  // Retener el primer envío para simular el cambio de sección antes de finalizar.
  let soltar;
  const espera=new Promise(ok=>{soltar=ok});
  await ctx.route("**/api/descarga",async r=>{await espera;await r.continue()});
  const inicio=ctx.waitForEvent("request",{timeout:30000,predicate:r=>r.url()===base+"/api/descarga"});
  await p.goto(base,{waitUntil:"domcontentloaded"});
  await inicio;
  for(const ruta of ["/bebidas","/bar"]){
    await p.goto(base+ruta,{waitUntil:"domcontentloaded"});
    await p.getByText(/Guardando precios/).waitFor();
  }
  soltar();
  await p.waitForSelector("#sin-red button:nth-of-type(2)",{timeout:120000});
  await ctx.unroute("**/api/descarga");
  let anterior=await p.evaluate(async()=> (await caches.match("/api/descarga")).headers.get("X-Guardado"));
  assert.ok(Number(anterior)>0);
  assert.equal(descargas,1);
  await p.reload({waitUntil:"domcontentloaded"});
  await p.waitForTimeout(9000);
  assert.equal(descargas,1);
  // Simular una copia de hace 13 horas y un navegador con ahorro de datos.
  await p.evaluate(async()=>{
    const cache=await caches.open("canasta-datos-1"),r=await cache.match("/api/descarga");
    await cache.put("/api/descarga",new Response(r.body,{headers:{"X-Guardado":String(Date.now()-13*3600000)}}));
  });
  await p.addInitScript(()=>Object.defineProperty(navigator.connection,"saveData",{value:true,configurable:true}));
  await p.reload({waitUntil:"domcontentloaded"});
  await p.waitForTimeout(9000);
  assert.equal(descargas,1);
  const renovacion=ctx.waitForEvent("request",{timeout:25000,predicate:r=>r.url()===base+"/api/descarga"});
  await p.evaluate(()=>{
    delete navigator.connection.saveData;
    navigator.connection.dispatchEvent(new Event("change"));
  });
  await renovacion;
  await p.waitForSelector("#sin-red button:nth-of-type(2)",{timeout:60000});
  anterior=await p.evaluate(async()=> (await caches.match("/api/descarga")).headers.get("X-Guardado"));
  assert.equal(descargas,2);
  await ctx.route("**/api/descarga",r=>r.fulfill({status:200,body:"descarga incompleta"}));
  await p.click("#sin-red button:first-of-type");
  await p.getByText(/Conservas la copia anterior/).waitFor();
  assert.equal(await p.evaluate(async()=> (await caches.match("/api/descarga")).headers.get("X-Guardado")),anterior);
  await p.close();
  await ctx.setOffline(true);
  p=await ctx.newPage();
  await p.goto(base+"/bebidas",{waitUntil:"domcontentloaded"});
  await p.waitForSelector("#lista h2");
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await p.fill("#buscar","coca");
  await p.waitForFunction(()=>/coca/i.test(document.querySelector("#lista h2")?.textContent));
  await p.press("#buscar","Escape");
  const nombre=await p.locator("#lista h2").first().innerText();
  await p.locator('#lista [aria-label^="Agregar a mi lista"]').first().click();
  await p.goto(base+"/",{waitUntil:"domcontentloaded"});
  await p.click("#cesta-movil");
  // El nombre puede llevar el aviso de precio anterior y repetirse entre los faltantes.
  await p.locator("#lineas-canasta .producto-canasta").filter({hasText:nombre}).waitFor();
  assert.match(await p.innerText("#canasta"),/copia del/);
  await p.click("#cerrar-canasta");
  await p.setViewportSize({width:1366,height:850});
  await p.goto(base+"/?catalogo=1",{waitUntil:"domcontentloaded"});
  await p.waitForSelector("#lista h2");
  assert.match(await p.innerText("#sin-red"),/Usando copia/);
  await ctx.setOffline(false);
  await p.click("#sin-red button:nth-of-type(2)");
  await p.waitForSelector("#lista h2");
  assert.match(await p.innerText("#sin-red"),/Copia disponible/);
  p.once("dialog",d=>d.accept());
  await p.getByText("Eliminar copia",{exact:true}).click();
  await p.getByText(/Guardado automático desactivado/).waitFor();
  await p.reload({waitUntil:"domcontentloaded"});
  await p.waitForTimeout(9000);
  assert.equal(descargas,3);
  assert.deepEqual(errores,[]);
  console.log("Copia, descarga interrumpida, búsqueda, lista, escritorio y reconexión correctos.");
}finally{await browser.close()}

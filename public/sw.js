const version="canasta-app-8";
const shell=new Set(["/","/bar","/bar.js","/bar.css","/motor/bar.js","/offline.html","/conexion.js","/motor-local.js","/catalogo.css","/historial.js","/lista.js",
  "/mis-listas.js","/alternativas.js","/canasta.js","/interfaz.css","/interfaz.js","/escaparate.js","/comparar.js",
  "/comun.css","/comun.js","/escaparate.css","/icon.svg","/icon-192.png","/icon-512.png","/mercado.svg","/manifest.webmanifest",
  ...["catalogo","alternativas","emparejar","marcas","referencia","busqueda","frescos","precio-litro","dia"].map(n=>"/motor/"+n+".js")]);
const paginas=new Set(["/","/bar","/bar.html","/index.html","/cervezas","/bebidas","/lacteos","/quesos","/cecinas","/carnes","/limpieza","/congelados"]);
self.addEventListener("install",e=>e.waitUntil((async()=>{
  const c=await caches.open(version);
  await c.addAll([...shell].map(path=>new Request(path,{cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if((k.startsWith("canasta-app-")&&k!==version)||k==="canasta-offline-1")await caches.delete(k);
  await self.clients.claim();
})()));
const sinSenal=new Set();
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=="GET"||u.origin!==location.origin)return;
  const pagina=r.mode==="navigate";
  if(pagina&&!paginas.has(u.pathname)){
    if(/^\/[a-z-]+\.html$/.test(u.pathname)||u.pathname==="/mayorista")
      e.respondWith(fetch(r).catch(()=>caches.match("/offline.html",{cacheName:version})));
    return;
  }
  if(!pagina&&!shell.has(u.pathname))return;
  e.respondWith((async()=>{
    const copia=await caches.match(pagina?(["/bar","/bar.html"].includes(u.pathname)?"/bar":"/"):u.pathname,{cacheName:version});
    if(!copia)return fetch(r);
    if(!navigator.onLine||(!pagina&&sinSenal.has(e.clientId)))return copia;
    try{
      const res=await fetch(r,{signal:AbortSignal.timeout(2500)});
      if(res.status<500)return res;
    }catch{}
    if(pagina&&e.resultingClientId){
      sinSenal.add(e.resultingClientId);
      setTimeout(()=>sinSenal.delete(e.resultingClientId),60000);
    }
    return copia;
  })());
});

// La descarga pertenece al sitio, no a la pestaña que la solicitó.
const datos="canasta-datos-1",ruta="/api/descarga",fallo="/ultimo-intento-copia";
let enCurso,controlAutomatico,esperarHasta=0;
async function guardarCopia(automatica){
  const cache=await caches.open(datos);
  const anterior=await cache.match(ruta);
  const fecha=Number(anterior?.headers.get("X-Guardado"))||0;
  if(automatica){
    if(fecha&&Date.now()-fecha<12*3600000)return {fecha};
    if(esperarHasta>Date.now())return {fecha,reintentar:esperarHasta-Date.now()};
    const intento=Number((await cache.match(fallo))?.headers.get("X-Intento"));
    if(Date.now()-intento<10*60000)return {fecha,pausa:true};
  }
  const control=new AbortController();
  const plazo=setTimeout(()=>control.abort(),120000);
  if(automatica)controlAutomatico=control;
  try{
    const r=await fetch(ruta,{cache:"no-store",priority:"low",signal:control.signal});
    if(!r.ok)throw Error();
    const blob=await r.blob();
    controlAutomatico=undefined;
    clearTimeout(plazo);
    // Validar cada bloque sin mantener el catálogo descomprimido en memoria.
    const lector=blob.stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()).getReader();
    let resto="",meta,total=0;
    for(;;){
      const {value,done}=await lector.read();
      if(done)break;
      const lineas=(resto+value).split("\n");
      resto=lineas.pop();
      for(const linea of lineas){
        const bloque=JSON.parse(linea);
        if(!meta)meta=bloque;
        else if(Array.isArray(bloque))total+=bloque.length;
        else throw Error();
      }
    }
    if(resto||!total||meta?.version!==1||meta.total!==total||!Number.isSafeInteger(meta.guardado))throw Error();
    await cache.put(ruta,new Response(blob,{headers:{"X-Guardado":String(meta.guardado)}}));
    await cache.delete(fallo);
    return {fecha:meta.guardado};
  }catch{
    if(control.signal.reason==="consulta")return {fecha,reintentar:60000};
    await cache.put(fallo,new Response("",{headers:{"X-Intento":String(Date.now())}}));
    return {fecha,error:true};
  }finally{clearTimeout(plazo);controlAutomatico=undefined}
}
self.addEventListener("message",e=>{
  if(e.data?.tipo==="prioridad-consulta"){
    // La transferencia se comparte entre pestañas. Nunca interrumpir un guardado manual.
    if(controlAutomatico)controlAutomatico.abort("consulta");
    esperarHasta=Math.max(esperarHasta,Date.now()+(controlAutomatico?60000:8000));
    return;
  }
  if(e.data?.tipo!=="guardar-catalogo"||!e.ports[0])return;
  enCurso??=guardarCopia(e.data.automatica).finally(()=>{enCurso=undefined});
  e.waitUntil(enCurso.then(r=>e.ports[0].postMessage(r),()=>e.ports[0].postMessage({error:true})));
});

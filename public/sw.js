const version="canasta-app-4";
const shell=new Set(["/","/bar","/bar.js","/bar.css","/motor/bar.js","/offline.html","/conexion.js","/motor-local.js","/catalogo.css","/historial.js","/lista.js",
  "/mis-listas.js","/alternativas.js","/canasta.js","/interfaz.css","/interfaz.js","/escaparate.js","/comparar.js",
  "/comun.css","/comun.js","/escaparate.css","/icon.svg","/icon-192.png","/icon-512.png","/mercado.svg","/manifest.webmanifest",
  ...["catalogo","alternativas","emparejar","referencia","busqueda","frescos","precio-litro","dia"].map(n=>"/motor/"+n+".js")]);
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

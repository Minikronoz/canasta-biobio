// Solo se guarda la página de ayuda. Nunca servir precios antiguos como actuales.
const cache="canasta-offline-1";
self.addEventListener("install",e=>e.waitUntil(caches.open(cache).then(c=>c.add("/offline.html"))));
self.addEventListener("fetch",e=>{
  if(e.request.mode==="navigate" && e.request.method==="GET")
    e.respondWith(fetch(e.request).catch(()=>caches.match("/offline.html")));
});

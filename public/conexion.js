(()=>{
  window.consultarCanasta=(...args)=>fetch(...args);
  if(!("serviceWorker" in navigator)||!window.isSecureContext)return;
  const registro=navigator.serviceWorker.register("/sw.js").catch(()=>null);
  if(!window.DecompressionStream||!window.TextDecoderStream||!window.caches||!AbortSignal.timeout)return;
  const caja=document.querySelector("#sin-red"),texto=caja.querySelector("span");
  const [guardar,volver,borrar]=caja.querySelectorAll("button");
  let fecha=0,fechaEnUso=0,motor,secuencia=0,ocupado=false;
  const pausa="canasta-pausa-copia";
  function pausada(){
    try{return !!localStorage.getItem(pausa)}catch{return true}
  }
  function limitada(){
    const red=navigator.connection;
    return red&&(red.saveData||["slow-2g","2g","3g"].includes(red.effectiveType)||
      (red.downlink>0&&red.downlink<1.5)||red.rtt>=350);
  }
  let pendiente,esperarHasta=0,consultas=0;
  function aplazar(){
    return ocupado||document.hidden||!navigator.onLine||limitada()||pausada()||consultas>0||Date.now()<esperarHasta;
  }
  const leerFecha=()=>caches.match("/api/descarga",{cacheName:"canasta-datos-1"}).then(r=>{
    fecha=Number(r?.headers.get("X-Guardado"))||0;
    pintar();
  }).catch(()=>{});
  const inicio=leerFecha();
  function pintar(aviso=""){
    const local=!!window.copiaLocal;
    caja.hidden=false;
    caja.classList.toggle("local",local);
    texto.textContent=aviso||(fecha?(local?"Usando copia del ":"Copia disponible del ")+new Date(local?fechaEnUso:fecha).toLocaleString("es-CL",{dateStyle:"medium",timeStyle:"short"}):
      !navigator.onLine?"Sin conexión. Aún no hay copia.":pausada()?"Guardado automático desactivado.":limitada()?"Guardado automático en pausa por la conexión. Puedes guardar manualmente.":"El catálogo se guardará automáticamente para usarlo sin conexión.");
    guardar.textContent=ocupado?"Descargando…":fecha?"Actualizar copia":"Guardar sin conexión";
    guardar.disabled=ocupado||!navigator.onLine;
    volver.hidden=!fecha||ocupado;
    volver.textContent=local?"Reintentar en línea":"Usar copia";
    borrar.hidden=!fecha||ocupado;
  }
  function crear(){return new Worker("/motor-local.js",{type:"module"})}
  function pedir(w,url){
    return new Promise((resolve,reject)=>{
      const id=++secuencia;
      function fin(){
        w.removeEventListener("message",recibir);
        w.removeEventListener("error",fallo);
      }
      function fallo(){fin();reject(Error("Copia no disponible"))}
      function recibir({data}){
        if(data.id!==id)return;
        fin();
        if(data.error)return fallo();
        resolve(data);
      }
      w.addEventListener("message",recibir);
      w.addEventListener("error",fallo);
      w.postMessage({id,url});
    });
  }
  async function descargar(automatica){
    if(ocupado||!navigator.onLine)return;
    ocupado=true;
    pintar("Guardando precios para usar sin conexión…");
    let aviso;
    try{
      if(!await registro)throw Error();
      const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,fallar)=>setTimeout(fallar,30000))]);
      const respuesta=await new Promise((ok,fallar)=>{
        if(automatica&&(consultas||Date.now()<esperarHasta||limitada()||pausada()||document.hidden||!navigator.onLine)){
          ok({fecha});return;
        }
        const canal=new MessageChannel();
        const plazo=setTimeout(()=>{canal.port1.close();fallar()},145000);
        canal.port1.onmessage=e=>{clearTimeout(plazo);canal.port1.close();ok(e.data)};
        reg.active.postMessage({tipo:"guardar-catalogo",automatica},[canal.port2]);
      });
      if(respuesta.error)throw Error();
      fecha=respuesta.fecha;
      if(respuesta.reintentar){
        programar(respuesta.reintentar);
        if(!fecha)aviso="Guardado aplazado para dar prioridad a tus búsquedas.";
      }
      if(respuesta.pausa&&!fecha)aviso="Descarga pendiente. Puedes reintentar manualmente.";
      if(!automatica)localStorage.removeItem(pausa);
      if(window.copiaLocal&&!automatica)location.reload();
    }catch{aviso=fecha?"No se pudo actualizar. Conservas la copia anterior.":"No se pudo guardar. Revisa la conexión y el espacio libre."}
    finally{ocupado=false;pintar(aviso)}
  }
  // Revalidar dentro del bloqueo para compartir una descarga entre pestañas.
  const exclusiva=fn=>navigator.locks?navigator.locks.request("canasta-descarga",fn):fn();
  guardar.onclick=()=>exclusiva(()=>descargar(false));
  async function actualizar(){
    if(aplazar())return;
    await exclusiva(async()=>{
      await leerFecha();
      if(aplazar())return;
      if(!fecha||Date.now()-fecha>=12*3600000)await descargar(true);
    });
  }
  function programar(demora=0){
    clearTimeout(pendiente);
    // En navegadores sin información de red dejamos más tiempo para la primera búsqueda.
    const reposo=navigator.connection?8000:15000;
    esperarHasta=Math.max(esperarHasta,Date.now()+Math.max(reposo,demora));
    pendiente=setTimeout(()=>actualizar().catch(()=>{}),esperarHasta-Date.now()+10);
  }
  function prioridad(){
    programar();
    navigator.serviceWorker.controller?.postMessage({tipo:"prioridad-consulta"});
  }
  inicio.then(()=>programar());
  addEventListener("online",()=>programar());
  document.addEventListener("visibilitychange",()=>programar());
  document.addEventListener("input",prioridad,true);
  navigator.connection?.addEventListener?.("change",()=>{
    if(limitada())prioridad();
    else programar();
    if(!ocupado)pintar();
  });
  volver.onclick=()=>{
    if(window.copiaLocal)sessionStorage.removeItem("usar-copia");
    else sessionStorage.setItem("usar-copia","1");
    location.reload();
  };
  borrar.onclick=async()=>{
    if(!confirm("¿Eliminar la copia y desactivar el guardado automático? Puedes reactivarlo guardando el catálogo otra vez. Tus listas y favoritos se conservarán."))return;
    localStorage.setItem(pausa,"1");
    await exclusiva(()=>caches.delete("canasta-datos-1"));
    sessionStorage.removeItem("usar-copia");
    fecha=0;
    if(window.copiaLocal)location.reload();
    else pintar();
  };
  for(const evento of ["online","offline"])addEventListener(evento,()=>pintar());
  window.consultarCanasta=async(url,opciones={})=>{
    if(/[?&]buscar=[^&]/.test(url))prioridad();
    consultas++;
    try{return await consultar(url,opciones)}
    finally{consultas--;programar()}
  };
  async function consultar(url,opciones){
    await inicio;
    if(!fecha)return fetch(url,opciones);
    if(!window.copiaLocal&&navigator.onLine&&sessionStorage.getItem("usar-copia")!=="1"){
      const control=new AbortController(),temporizador=setTimeout(()=>control.abort(),3500);
      const cancelar=()=>control.abort();
      opciones.signal?.addEventListener("abort",cancelar);
      try{
        const r=await fetch(url,{...opciones,signal:control.signal});
        if(r.status<500){
          const datos=await r.blob();
          if(!window.copiaLocal)return new Response(datos,{status:r.status,headers:r.headers});
        }
      }catch(e){if(opciones.signal?.aborted)throw e}
      finally{clearTimeout(temporizador);opciones.signal?.removeEventListener("abort",cancelar)}
    }
    opciones.signal?.throwIfAborted();
    try{
      const respuesta=await pedir(motor??=crear(),url);
      fechaEnUso=respuesta.fecha;
      window.copiaLocal=new Date(fechaEnUso).toLocaleDateString("es-CL");
      if(document.querySelector("#disponible"))document.querySelector("#disponible").nextSibling.textContent="Con precio al guardar o el día anterior";
      pintar();
      return Response.json(respuesta.resultado);
    }catch(e){pintar("No se pudo leer la copia. Vuelve a descargarla con internet.");throw e}
  };
})();
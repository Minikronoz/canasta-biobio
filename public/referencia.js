const el = id => document.getElementById(id);
const pesos = new Intl.NumberFormat("es-CL", {style:"currency", currency:"CLP"});
const fecha = dia => dia.split("-").reverse().join("/");
function nodo(tag, texto) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  return elemento;
}
function calcularDia(tienda, dia, cantidad) {
  const precios = Array(cantidad).fill(null);
  for (const registro of tienda.precios) {
    if (registro.dia === dia) precios[registro.item] = registro.precio>0 ? registro.precio : null;
  }
  const validos = precios.filter(p => Number.isFinite(p) && p > 0);
  return { precios, cubiertos: validos.length, total: validos.length === cantidad ? validos.reduce((a,b) => a+b,0) : null };
}
function productosComunes(resultados) {
  return resultados[0].precios.flatMap((_,i)=>resultados.every(r=>r.precios[i]>0)?[i]:[]);
}
async function iniciar() {
  const canasta=new URLSearchParams(location.search).get("canasta")==="original"?"original":"universal";
  document.querySelector('.tipo-canasta a[href="?canasta='+canasta+'"]').setAttribute("aria-current","page");
  const respuesta = await fetch("/api/referencia?canasta="+canasta);
  if (!respuesta.ok) throw new Error();
  const {basicos, fechas, tiendas} = await respuesta.json();
  if (!fechas.length) {
    el("estado").textContent = "Aún no hay observaciones para estos básicos.";
    return;
  }
  const serie=tiendas.map(t=>{
    const porDia=new Map(fechas.map(d=>[d,[]]));
    for(const p of t.precios)porDia.get(p.dia)?.push(p);
    return new Map(fechas.map(d=>[d,calcularDia({precios:porDia.get(d)},d,basicos.length)]));
  });
  function variacion(i,dia,dias){
    const d=new Date(dia);
    d.setUTCDate(d.getUTCDate()-dias);
    const previo=serie[i].get(d.toISOString().slice(0,10))?.total;
    const actual=serie[i].get(dia)?.total;
    if(!actual||!previo)return "Sin comparación";
    return (actual/previo-1).toLocaleString("es-CL",{style:"percent",maximumFractionDigits:1,signDisplay:"exceptZero"});
  }
  el("dia").disabled=false;
  el("dia").replaceChildren(...fechas.map(d => new Option(fecha(d), d)));
  el("tienda").replaceChildren(...tiendas.map((t,i) => new Option(t.nombre, String(i))));
  function elegirCompleta(){
    const totales=serie.map(m=>m.get(el("dia").value)?.total??Infinity);
    const indice=totales.indexOf(Math.min(...totales));
    if(indice>=0)el("tienda").value=String(indice);
  }
  const solicitado=new URLSearchParams(location.search).get("dia");
  if(fechas.includes(solicitado))el("dia").value=solicitado;
  elegirCompleta();
  function actualizarDesde() {
    const previa=el("desde").value;
    const anteriores = fechas.filter(d => d < el("dia").value);
    el("desde").replaceChildren(...anteriores.map(d => new Option(fecha(d), d)));
    if(anteriores.includes(previa))el("desde").value=previa;
    el("desde").disabled = !anteriores.length;
    if (!anteriores.length) el("desde").add(new Option("Sin fecha anterior", ""));
  }
  function mostrar() {
    const dia=el("dia").value;
    const resultados=serie.map(m=>m.get(dia));
    const urlDia=new URL(location.href);
    if(dia===fechas[0])urlDia.searchParams.delete("dia");
    else urlDia.searchParams.set("dia",dia);
    history.replaceState(null,"",urlDia);
    const comunes=productosComunes(resultados);
    el("comunes").hidden=!comunes.length || comunes.length===basicos.length;
    el("titulo-comunes").textContent=comunes.length===1?"1 producto en común":comunes.length+" productos en común";
    el("incluidos").replaceChildren(...comunes.map(i=>nodo("li",basicos[i])));
    const subtotales=resultados.map((r,i)=>({nombre:tiendas[i].nombre,suma:comunes.reduce((s,j)=>s+r.precios[j],0)}));
    el("subtotales").replaceChildren(...subtotales.sort((a,b)=>a.suma-b.suma).map(({nombre,suma})=>{
      const fila=nodo("li","");
      fila.append(nodo("span",nombre),nodo("b",pesos.format(suma)));
      return fila;
    }));
    const totales = resultados.map(r => r.total).filter(t => t !== null);
    const minimo=Math.min(...totales);
    for(const a of document.querySelectorAll(".tipo-canasta a")){
      const url=new URL(a.href);
      if(dia===fechas[0])url.searchParams.delete("dia");
      else url.searchParams.set("dia",dia);
      a.setAttribute("href",url.search);
    }
    el("diferencia").textContent = totales.length >= 2 ? pesos.format(Math.max(...totales)-minimo)+" de diferencia entre la canasta más barata y la más cara." : "Se necesitan dos listas completas para comparar totales.";
    el("resultados").replaceChildren(...resultados.map((r,i)=>({r,i})).sort((a,b)=>(a.r.total??Infinity)-(b.r.total??Infinity)||b.r.cubiertos-a.r.cubiertos).map(({r,i}) => {
      const tarjeta = document.createElement("article");
      tarjeta.append(nodo("h3", tiendas[i].nombre), nodo("b", r.total === null ? "Sin total completo" : pesos.format(r.total)), nodo("small", r.cubiertos+" de "+basicos.length+" precios"));
      if(r.total!==null && totales.length>1 && r.total===Math.min(...totales)){
        tarjeta.className="ganadora";
        tarjeta.append(nodo("strong",totales.filter(t=>t===r.total).length>1?"Empate en menor total":"Menor total"));
      }
      if(r.total!==null && r.total>minimo)tarjeta.append(nodo("span",pesos.format(r.total-minimo)+" más"));
      if(r.cubiertos<basicos.length){
        const faltan=nodo("details",""), lista=nodo("ul","");
        r.precios.forEach((p,j)=>{
          if(!p)lista.append(nodo("li",basicos[j]+(tiendas[i].productos[j]?" · Sin precio ese día":" · Sin ficha equivalente")));
        });
        faltan.append(nodo("summary","Ver faltantes ("+(basicos.length-r.cubiertos)+")"),lista);
        tarjeta.append(faltan);
      }
      const ultima=fechas.find(d=>d<=dia && serie[i].get(d).total!==null);
      if(r.total===null && ultima){
        const acceso=nodo("button","Última completa · "+fecha(ultima));
        acceso.onclick=()=>{el("dia").value=ultima;el("tienda").value=String(i);actualizarDesde();mostrar()};
        tarjeta.append(acceso);
      }
      if(r.total!==null)for(const dias of [7,30]){
        const cambio=variacion(i,dia,dias);
        if(cambio!=="Sin comparación")tarjeta.append(nodo("small",dias+" días · "+cambio));
      }
      return tarjeta;
    }));
    const indice = Number(el("tienda").value);
    const desde = el("desde").value;
    const anterior=serie[indice].get(desde)??{precios:basicos.map(()=>null)};
    const cambios=[];
    el("col-desde").textContent = desde ? fecha(desde) : "Anterior";
    el("col-hasta").textContent = fecha(el("dia").value);
    const filtro = el("variacion").value;
    const filas = [];
    let comparables = 0;
    basicos.forEach((nombre,i) => {
      const precio = resultados[indice].precios[i];
      const previo = anterior.precios[i];
      const delta = precio > 0 && previo > 0 ? precio - previo : null;
      if (delta !== null){comparables++;if(delta)cambios.push({nombre,delta})}
      const direccion = delta > 0 ? "alza" : delta < 0 ? "baja" : "";
      if (filtro !== "todos" && !(direccion && (filtro === "cambios" || filtro === direccion))) return;
      const fila = document.createElement("tr");
      const producto = tiendas[indice].productos[i];
      const celda = nodo("td","Sin ficha equivalente");
      if (producto) {
        const enlace = nodo("a",producto.nombre);
        enlace.href = producto.url;
        enlace.target = "_blank";
        enlace.rel = "noopener";
        celda.replaceChildren(enlace);
      }
      const cambio = nodo("td", "Sin comparación");
      if (delta !== null) {
        cambio.textContent = delta === 0 ? "Sin cambio" : (delta > 0 ? "Subió " : "Bajó ") + pesos.format(Math.abs(delta));
        cambio.className = direccion;
      }
      fila.append(nodo("td",nombre), celda, nodo("td", previo === null ? "Sin precio" : pesos.format(previo)),
        nodo("td", precio === null ? "Sin precio" : pesos.format(precio)), cambio);
      for(const [j,td] of Array.from(fila.cells).entries())td.dataset.titulo=el("detalle").closest("table").tHead.rows[0].cells[j].textContent;
      filas.push({ fila, magnitud: delta === null ? -1 : Math.abs(delta) });
    });
    if (el("orden-cambio").value === "magnitud") filas.sort((a, b) => b.magnitud - a.magnitud);
    el("detalle").replaceChildren(...filas.map(item => item.fila));
    cambios.sort((a,b)=>a.delta-b.delta);
    const resumen=el("extremos");
    resumen.replaceChildren();
    for(const [nombre,item,signo] of [["Mayor baja",cambios[0],-1],["Mayor alza",cambios.at(-1),1]]){
      const bloque=nodo("div","");
      bloque.className=signo<0?"baja":"alza";
      bloque.append(nodo("strong",nombre),nodo("span",item && item.delta*signo>0?item.nombre+" · "+pesos.format(Math.abs(item.delta)):comparables?"Sin cambios en esta dirección":"Sin datos comparables"));
      resumen.append(bloque);
    }
    const aviso = el("sin-coincidencias");
    aviso.hidden = filas.length > 0;
    aviso.textContent = comparables ? "Ningún producto coincide con esta variación." : "Faltan precios comparables entre las dos fechas para esta tienda.";
  }
  actualizarDesde();
  el("dia").onchange = () => { actualizarDesde(); mostrar(); };
  el("desde").onchange = mostrar;
  el("tienda").onchange = mostrar;
  el("variacion").onchange = mostrar;
  el("orden-cambio").onchange = mostrar;
  mostrar();
  el("estado").hidden = true;
  el("informe").hidden = false;
  const dias = [...fechas].reverse();
  new Chart(el("tendencia"), {type:"line", data:{labels:dias.map(fecha),datasets:tiendas.map((t,i) => ({
    tienda:i, label:t.nombre, data:dias.map(d => serie[i].get(d).total),
    borderColor:["#14634d","#aa482a","#325d9b","#865798","#876518"][i], spanGaps:false,
  })).filter(s=>s.data.some(v=>v!==null))},options:{animation:false,onClick:(_,puntos)=>{const punto=puntos[0];if(!punto)return;el("dia").value=dias[punto.index];el("tienda").value=String(Chart.getChart(el("tendencia")).data.datasets[punto.datasetIndex].tienda);actualizarDesde();mostrar();el("dia").focus()},responsive:true,maintainAspectRatio:false,scales:{y:{ticks:{callback:v => pesos.format(v)}}}}});
}
iniciar().catch(() => {
  el("estado").hidden = false;
  el("estado").textContent = "No se pudo cargar el informe. ";
  const reintentar=nodo("button","Reintentar");
  reintentar.onclick=()=>location.reload();
  el("estado").append(reintentar);
});

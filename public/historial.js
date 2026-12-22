let grafico, consultaHistorial=0;
let cargaGrafico;
function cargarGrafico(){
  if(window.Chart)return Promise.resolve();
  return cargaGrafico??=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="/chart.js";
    script.onload=resolve;
    script.onerror=()=>{cargaGrafico=undefined;reject(new Error("Gráfico no disponible"))};
    document.head.append(script);
  });
}
async function mostrarHistorial(nombre, ofertas) {
  const turno=++consultaHistorial;
  const dialog=document.getElementById("historial");
  const resumen=document.getElementById("resumen-historial");
  grafico?.destroy(); grafico=null;
  document.getElementById("titulo-historial").textContent=nombre;
  resumen.textContent="Cargando historial…";
  const zonaGrafico=dialog.querySelector(".grafico");
  zonaGrafico.hidden=true;dialog.scrollTop=0;
  dialog.showModal();
  try {
    const [resultados]=await Promise.all([Promise.allSettled(ofertas.map(async o=>{
      const r=await fetch("/api/historial/"+o.origen+"/"+o.id);
      if(!r.ok)throw new Error();
      const puntos=await r.json();
      const data=puntos.map(v=>({x:Date.parse(v.observadoEn),y:v.precioCLP}))
        .filter(p=>Number.isFinite(p.x)&&Number.isSafeInteger(p.y)&&p.y>0)
        .sort((a,b)=>a.x-b.x);
      return {label:o.nombre,data};
    })),cargarGrafico()]);
    if(turno!==consultaHistorial || !dialog.open)return;
    const series=resultados.filter(r=>r.status==="fulfilled").map(r=>r.value);
    const fallidas=resultados.flatMap((r,i)=>r.status==="rejected"?[ofertas[i].nombre]:[]);
    if(!series.length&&fallidas.length)throw new Error();
    const dias=[...new Set(series.flatMap(s=>s.data.map(p=>p.x)))].sort((a,b)=>a-b);
    if(!dias.length){resumen.textContent=fallidas.length?"Sin precios disponibles en las tiendas consultadas. No se pudo consultar: "+fallidas.join(", ")+".":"Sin precios disponibles en estas tiendas.";return}
    const fechaCorta=x=>new Date(x).toLocaleDateString("es-CL",{day:"numeric",month:"short",timeZone:"UTC"});
    const puntos=series.flatMap(s=>s.data.map(v=>({...v,tienda:s.label})));
    const minimo=puntos.reduce((a,b)=>b.y<a.y||b.y===a.y&&b.x>a.x?b:a);
    const ultimo=Math.min(...puntos.filter(v=>v.x===dias.at(-1)).map(v=>v.y));
    const cab=nodo("div");cab.className="resumen-precio";
    cab.append(nodo("small",fechaCorta(dias[0])+" – "+fechaCorta(dias.at(-1))+" · "+dias.length+(dias.length===1?" día con precio":" días con precio")),
      nodo("strong","Mínimo registrado · "+moneda.format(minimo.y)),
      nodo("span",minimo.tienda+" · "+fechaCorta(minimo.x)));
    if(dias.length>1)cab.append(nodo("span",ultimo===minimo.y?"La última lectura iguala el mínimo.":"El mejor precio del "+fechaCorta(dias.at(-1))+" supera el mínimo en "+moneda.format(ultimo-minimo.y)+"."));
    resumen.replaceChildren(cab);
    if(fallidas.length)resumen.append(nodo("p","Historial parcial. No se pudo consultar: "+fallidas.join(", ")+"."));
    const estable=series.every(s=>s.data.every(v=>v.y===s.data[0].y));
    if(estable&&dias.length>1&&series.some(s=>s.data.length>1))resumen.append(nodo("p","Sin cambios en las tiendas con más de una lectura."));
    for(const {label,data} of series){
      if(!data.length)continue;
      const fin=data.at(-1),fila=nodo("div");
      fila.className="fila-historial";
      fila.append(nodo("b",label+" · "+fechaCorta(fin.x)),nodo("b",moneda.format(fin.y)));
      const anterior=data.at(-2),delta=anterior?fin.y-anterior.y:0;
      const variacion=delta?(delta<0?"Bajó ":"Subió ")+moneda.format(Math.abs(delta))+" ("+Math.abs(delta/anterior.y*100).toLocaleString("es-CL",{maximumFractionDigits:1})+" %)":"Sin cambio";
      const texto=nodo("span",anterior?variacion+" vs. "+fechaCorta(anterior.x):"Primera lectura");
      if(delta)texto.className=delta<0?"bajo":"subio";
      if(!estable||!anterior)fila.append(texto);
      if(!estable&&anterior)fila.append(nodo("span","Promedio "+moneda.format(Math.round(data.reduce((s,p)=>s+p.y,0)/data.length))));
      resumen.append(fila);
    }
    if(dias.length===1){resumen.append(nodo("p","El gráfico aparecerá con una segunda fecha."));return}
    zonaGrafico.hidden=false;
    const colores=["#14634d","#aa482a","#325d9b","#865798","#876518","#596569","#157b90","#ad3661"];
    grafico=new Chart(document.getElementById("serie"),{type:"line",data:{labels:dias.map(d=>fecha.format(new Date(d))),datasets:series.map((s,i)=>({...s,data:dias.map(d=>s.data.find(p=>p.x===d)?.y??null),borderColor:colores[i%colores.length],backgroundColor:colores[i%colores.length],pointRadius:4,spanGaps:true}))},
      options:{responsive:true,maintainAspectRatio:false,scales:{x:{type:"category",ticks:{maxTicksLimit:5,maxRotation:0}},y:{ticks:{callback:v=>moneda.format(v)}}},
      plugins:{tooltip:{callbacks:{label:i=>i.dataset.label+" · "+moneda.format(i.parsed.y)}}}}});
  }catch{if(turno===consultaHistorial)resumen.textContent="No se pudo cargar el historial.";}
}

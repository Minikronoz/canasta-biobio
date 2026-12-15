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
  dialog.showModal();
  try {
    const [series]=await Promise.all([Promise.all(ofertas.map(async o=>{
      const r=await fetch("/api/historial/"+o.origen+"/"+o.id);
      if(!r.ok)throw new Error();
      const puntos=await r.json();
      return {label:o.nombre,data:puntos.map(v=>({x:Date.parse(v.observadoEn),y:v.precioCLP}))};
    })),cargarGrafico()]);
    if(turno!==consultaHistorial || !dialog.open)return;
    const dias=[...new Set(series.flatMap(s=>s.data.map(p=>p.x)))].sort((a,b)=>a-b);
    if(!dias.length){resumen.textContent="Sin precios disponibles en estas tiendas.";return}
    const leyendas=series.map(({label,data})=>{
      if(!data.length)return label+" · Sin registros";
      if(data.length===1)return label+" · Un día con precio de "+moneda.format(data[0].y);
      const delta=data.at(-1).y-data[0].y;
      return label+" · "+(delta===0?"Sin cambio neto":(delta>0?"Subió ":"Bajó ")+moneda.format(Math.abs(delta)))+" entre el primer y último día";
    });
    resumen.textContent="Última lectura de cada día en Chile, solo con stock y precio. "+leyendas.join(". ");
    const colores=["#14634d","#aa482a","#325d9b","#865798","#876518","#596569","#157b90","#ad3661"];
    grafico=new Chart(document.getElementById("serie"),{type:"line",data:{labels:dias.map(d=>fecha.format(new Date(d))),datasets:series.map((s,i)=>({...s,data:dias.map(d=>s.data.find(p=>p.x===d)?.y??null),borderColor:colores[i],backgroundColor:colores[i],pointRadius:4}))},
      options:{responsive:true,maintainAspectRatio:false,scales:{x:{type:"category",ticks:{maxTicksLimit:5,maxRotation:0}},y:{ticks:{callback:v=>moneda.format(v)}}},
      plugins:{tooltip:{callbacks:{label:i=>i.dataset.label+" · "+moneda.format(i.parsed.y)}}}}});
  }catch{if(turno===consultaHistorial)resumen.textContent="No se pudo cargar el historial.";}
}

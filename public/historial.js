let grafico, consultaHistorial=0;
async function mostrarHistorial(nombre, ofertas) {
  const turno=++consultaHistorial;
  const dialog=document.getElementById("historial");
  const resumen=document.getElementById("resumen-historial");
  grafico?.destroy(); grafico=null;
  document.getElementById("titulo-historial").textContent=nombre;
  resumen.textContent="Cargando historial…";
  dialog.showModal();
  try {
    const series=await Promise.all(ofertas.map(async o=>{
      const r=await fetch("/api/historial/"+o.origen+"/"+o.id);
      if(!r.ok)throw new Error();
      const puntos=await r.json();
      return {label:o.nombre,data:puntos.map(v=>({x:Date.parse(v.observadoEn),y:v.precioCLP}))};
    }));
    if(turno!==consultaHistorial || !dialog.open)return;
    const leyendas=series.map(({label,data})=>{
      if(!data.length)return label+" · Sin registros";
      if(data.length===1)return label+" · Una observación de "+moneda.format(data[0].y);
      const delta=data.at(-1).y-data[0].y;
      return label+" · "+(delta===0?"Sin cambio neto":(delta>0?"Subió ":"Bajó ")+moneda.format(Math.abs(delta)))+" entre la primera y última observación";
    });
    resumen.textContent=leyendas.join(". ");
    const colores=["#14634d","#aa482a","#325d9b","#865798","#876518","#596569"];
    grafico=new Chart(document.getElementById("serie"),{type:"line",data:{datasets:series.map((s,i)=>({...s,borderColor:colores[i],backgroundColor:colores[i],pointRadius:4}))},
      options:{responsive:true,maintainAspectRatio:false,scales:{x:{type:"linear",ticks:{maxTicksLimit:3,callback:v=>fecha.format(new Date(v))}},y:{ticks:{callback:v=>moneda.format(v)}}},
      plugins:{tooltip:{callbacks:{title:items=>fecha.format(new Date(items[0].parsed.x)),label:i=>i.dataset.label+" · "+moneda.format(i.parsed.y)}}}}});
  }catch{if(turno===consultaHistorial)resumen.textContent="No se pudo cargar el historial.";}
}

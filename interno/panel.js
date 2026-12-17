const movil=location.pathname.startsWith("/monitor/");
let expira;
function bloquear(){
  document.body.replaceChildren();
  location.replace("/monitor/entrar");
}
if(movil){
  const salir=document.createElement("button");
  salir.id="salir";salir.textContent="Cerrar sesión";
  salir.onclick=async()=>{
    try{await fetch("/monitor/salir",{method:"POST"})}finally{bloquear()}
  };
  document.querySelector("header small").replaceWith(salir);
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)document.body.hidden=true;
    else if(expira && Date.now()>=expira)bloquear();
    else document.body.hidden=false;
  });
}
const $=id=>document.getElementById(id);
const num=n=>n.toLocaleString("es-CL");
const hora=v=>v?new Date(v).toLocaleTimeString("es-CL",{timeZone:"America/Santiago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}):"—";
const fecha=d=>new Date(d+"T12:00:00Z").toLocaleDateString("es-CL",{day:"numeric",month:"short",timeZone:"America/Santiago"});
const tiempo=s=>s==null?"—":Math.floor(s/60)+" min "+String(s%60).padStart(2,"0")+" s";
const siglas={jumbo:"J",santaisabel:"SI",unimarc:"U",acuenta:"aC",alvi:"A"};
const iconos=["M3 7l9-5 9 5-9 5zM3 7v10l9 5 9-5V7M12 12v10","M5 12l5 5L20 6","M20 11a8 8 0 1 0-1 6M20 5v6h-6","M12 3 2 21h20zM12 10v4m0 3v1"];
const cambio=(n,p)=>!n||!p?"—":(n>p?"+":"")+((n-p)*100/p).toLocaleString("es-CL",{maximumFractionDigits:1})+" %";
let datos,ocupado=false,automatico=true;
function problemas(t){
  return [t.anteriores?num(t.anteriores)+" precios de días anteriores":null,
    t.sinMarca?num(t.sinMarca)+" sin marca":null,t.invalidos?num(t.invalidos)+" precios inválidos":null].filter(Boolean);
}
function ver(t){
  $("nombre").textContent=t.nombre+" · "+fecha(datos.dia);
  const d=t.tarea;
  $("info").innerHTML="<b>"+num(t.total)+" productos · "+num(t.precio)+" con precio · "+num(t.agotados)+" agotados</b><p>Duración "+tiempo(d?.segundos)+" · Último lote "+hora(t.hora)+" · "+cambio(t.total,t.previo)+" frente a ayer</p>";
  if(problemas(t).length)$("info").append(document.createTextNode(problemas(t).join(" · ")));
  if(d?.estado==="failure")$("info").innerHTML+="<p>GitHub marcó un fallo. Los conteos de Atlas incluyen posibles recuperaciones posteriores.</p>";
  $("pasillos").innerHTML=t.categorias.map(c=>'<tr><td>'+c.nombre+(c.traslado?"<small>Reubicados · "+c.traslado+"</small>":"")+(c.fallo?'<small class="negativo">Falló en GitHub</small>':c.pendiente?'<small>Sin actualización</small>':"")+'</td><td>'+num(c.total)+'</td><td>'+num(c.precio)+'</td><td class="'+(c.baja?"negativo":"")+'">'+cambio(c.total,c.previo)+'</td><td>'+hora(c.hora)+'</td></tr>').join("");
  $("enlace").innerHTML=(d?'<a target="_blank" rel="noopener noreferrer" href="https://github.com/Minikronoz/canasta-biobio/actions/runs/'+Number(d.run)+'">Revisar ejecución en GitHub ↗</a>':"Duración no disponible")+'<p>— indica que faltan datos comparables. Horas de Chile.</p>';
  $("detalle").showModal();
}
function dibujar(){
  const lista=datos.tiendas;
  const suma=k=>lista.reduce((n,t)=>n+t[k],0);
  const total=suma("total"),precio=suma("precio"),fallos=lista.filter(t=>t.alerta);
  const tareas=lista.filter(t=>t.tarea);
  const metricas=[
   ["Productos del día",num(total),suma("previo")&&total?cambio(total,suma("previo"))+" frente a ayer":"Sin comparación diaria"],
   ["Con precio",num(precio),num(suma("agotados"))+" agotados"],
   ["Última carga",tareas.length?num(suma("recientes")):"—",tareas.length+" de 5 cadenas con registro"],
   ["Cadenas con alerta",num(fallos.length),!total?"Sin lecturas":lista.filter(t=>t.total).length+" cadenas con datos"]
  ];
  $("metricas").innerHTML=metricas.map(([label,n,sub],i)=>'<article><div class="row">'+label+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+iconos[i]+'"/></svg></div><strong>'+n+'</strong><small>'+sub+'</small></article>').join("");
  const turnos=datos.turnos??[];
  const calidad=datos.calidad?num(suma("anteriores"))+" precios anteriores excluidos · "+num(suma("sinMarca"))+" disponibles sin marca · "+num(suma("invalidos"))+" precios inválidos":"Calidad pendiente de verificación";
  const zona=$("calidad");
  zona.innerHTML="<h2>Calidad y horarios de Chile</h2><p>"+calidad+"</p>";
  if(datos.github==="error")zona.insertAdjacentHTML("beforeend","<p>Horarios automáticos sin verificar en GitHub.</p>");
  for(const t of turnos){
    const fila=document.createElement("p");
    const titulo=document.createElement("b");
    titulo.textContent=(t.prevista==="09:00"?"Mañana":"Tarde")+" · "+t.prevista;
    fila.append(titulo," · "+t.estado+(t.hora?" · Inicio "+t.hora:"")+(t.desfase?" · Fuera de horario":""));
    if(t.run){
      const enlace=document.createElement("a");
      enlace.href="https://github.com/Minikronoz/canasta-biobio/actions/runs/"+Number(t.run);
      enlace.target="_blank";enlace.rel="noopener noreferrer";enlace.textContent=" Ver ejecución ↗";
      fila.append(enlace);
    }
    const carga=datos.cargas?.find(c=>c.turno===Number(t.prevista.slice(0,2)));
    if(t.control){
      const link=document.createElement("a");
      link.href="https://github.com/Minikronoz/canasta-biobio/actions/runs/"+Number(t.control.id);
      const estado=t.control.estado;
      link.textContent=" · Control de respaldo "+(estado==="success"?"finalizado":estado==="en curso"?estado:"sin completar")+" ↗";
      link.target="_blank";link.rel="noopener noreferrer";fila.append(link);
    }
    if(!carga)fila.append(" · Sin verificación de categorías en Atlas");
    if(carga?.verificadas){
      fila.append(" · "+carga.verificadas+" categorías verificadas");
      if(carga.recuperadas){
        const link=document.createElement("a");
        link.href="https://github.com/Minikronoz/canasta-biobio/actions/runs/"+Number(carga.respaldo);
        link.textContent=" · "+carga.recuperadas+" por respaldo ↗";
        link.target="_blank";link.rel="noopener noreferrer";
        fila.append(link);
      }
      if(!carga.faltan.length)fila.append(" · Cobertura completa");
      else{
        const detalle=document.createElement("details"),titulo=document.createElement("summary");
        titulo.textContent=carga.faltan.length+" pendientes";
        detalle.append(titulo,carga.faltan.join(", "));fila.append(detalle);
        if(carga.vencido)fila.classList.add("negativo");
      }
    }else if(carga?.vencido&&t.estado!=="Completada"&&t.estado!=="Aún no programada"){
      fila.append(" · Más de 45 min sin categorías verificadas");
      fila.classList.add("negativo");
    }
    zona.append(fila);
  }
  if(!datos.movimientos)zona.insertAdjacentHTML("beforeend","<p>Cambios de categoría sin verificar.</p>");
  if(datos.manual){
    const nota=document.createElement("p");
    nota.textContent="La última carga fue manual. Inicio "+datos.manual+".";
    zona.append(nota);
  }
  zona.classList.toggle("desfase",turnos.some(t=>t.alerta)||datos.cargas?.some(c=>c.vencido&&c.verificadas&&c.faltan.length));
  const visibles=$("alertas").checked?fallos:lista;
  $("vacio").hidden=!!visibles.length;
  $("filas").innerHTML=visibles.map(t=>{
    const estado=t.tarea?.estado==="en curso"?"En curso":t.alerta?"Revisar":!t.total?"Sin datos":t.tarea?"Completa":"Sin registro";
    return '<tr><td><button class="row cadena '+t.id+'"><span>'+siglas[t.id]+'</span><div>'+t.nombre+'<small>Último lote '+hora(t.hora)+'</small></div></button></td><td><b>'+num(t.total)+'</b><small>'+num(t.precio)+' con precio</small></td><td class="'+(t.total&&t.previo?(t.total>=t.previo?"positivo":"negativo"):"")+'">'+cambio(t.total,t.previo)+'</td><td>'+tiempo(t.tarea?.segundos)+'</td><td><span class="pill '+(t.alerta?'atencion':estado==="Completa"?"":"neutro")+'">'+estado+'</span></td><td class="flecha">›</td></tr>';
  }).join("");
  [...$("filas").children].forEach((tr,i)=>tr.onclick=()=>ver(visibles[i]));
  const max=Math.max(1,...datos.serie.map(d=>d.total));
  $("grafico").innerHTML=datos.serie.map(({fecha:f,total:n})=>{
    const h=Math.round(84*n/max);
    return '<button aria-pressed="'+(f===datos.dia)+'" title="'+fecha(f)+' · '+(n?num(n):"Sin datos")+'">'+(n?num(n):"—")+'<svg viewBox="0 0 32 90" aria-hidden="true"><rect x="3" y="'+(89-h)+'" rx="4" width="26" height="'+h+'"/></svg>'+f.slice(-2)+'</button>';
  }).join("");
  [...$("grafico").children].forEach((b,i)=>b.onclick=()=>seleccionar(datos.serie[i].fecha));
  $("avisos").replaceChildren();
  for(const t of fallos){
    const mensajes=t.categorias.filter(c=>c.fallo||c.baja).map(c=>c.fallo?c.nombre+" falló en GitHub. "+(c.total?num(c.total)+" fichas en Atlas.":"Sin fichas en Atlas."):c.nombre+" · "+(c.total?cambio(c.total,c.previo):"sin registros")+" frente a ayer.");
    mensajes.push(...problemas(t));
    const b=document.createElement("button");
    b.innerHTML='<b>'+t.nombre+' ›</b>'+(mensajes.slice(0,2).join(" ")||"Revisa la ejecución y la cobertura.")+(mensajes.length>2?" Ver más…":"");
    b.onclick=()=>ver(t);$("avisos").append(b);
  }
  if(!fallos.length)$("avisos").innerHTML="<p>"+(!total?"Sin registros para evaluar.":datos.github!=="ok"?"Sin caídas detectadas. Ejecuciones sin verificar.":"Sin fallos ni caídas de 15 % o más.")+"</p>";
  $("estado").textContent="Lectura "+hora(datos.lectura)+" · Hora de Chile · "+(datos.github==="ok"?"Atlas y GitHub Actions":datos.github==="error"?"GitHub no disponible":"Sin carga registrada en GitHub");
  $("vista").hidden=false;
}
async function consultar(dia){
  const r=await fetch("./datos"+(dia?"?dia="+dia:""));
  if(movil && r.status===401){bloquear();throw Error()}
  if(movil && !expira && r.ok){
    expira=Number(r.headers.get("X-Monitor-Vence"));
    setTimeout(bloquear,Math.max(0,expira-Date.now()));
  }
  if(!r.ok)throw Error();
  return r.json();
}
function seleccionar(dia){if(!ocupado){automatico=false;cargar(dia)}}
async function cargar(dia){
  if(ocupado)return;
  ocupado=true;
  $("actualizar").disabled=$("fecha").disabled=true;
  $("estado").textContent="Consultando Atlas y GitHub Actions…";
  try{
    let d=await consultar(dia);
    if(automatico && !d.tiendas.some(t=>t.total||t.tarea)){
      const anterior=d.serie.filter(s=>s.total).at(-1);
      if(anterior)d=await consultar(anterior.fecha);
    }
    datos=d;
    $("fecha").replaceChildren(...d.dias.map((f,i)=>new Option((i===0?"Hoy · ":"")+fecha(f)+" "+f.slice(0,4),f,false,f===d.dia)));
    dibujar();
  }catch{
    $("estado").textContent="No se pudo actualizar. "+(datos?"Última lectura válida "+hora(datos.lectura):"Revisa la conexión.");
    if(datos)$("fecha").value=datos.dia;
  }finally{
    ocupado=false;$("actualizar").disabled=false;$("fecha").disabled=!datos;
  }
}
$("cerrar").onclick=()=>$("detalle").close();
$("fecha").onchange=()=>seleccionar($("fecha").value);
$("actualizar").onclick=()=>cargar(automatico?undefined:datos?.dia);
$("alertas").onchange=dibujar;
cargar();
setInterval(()=>{if(!document.hidden&&!$("detalle").open)$("actualizar").click()},180000);

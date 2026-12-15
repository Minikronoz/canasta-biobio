// Las listas permanecen en este navegador. Los precios se vuelven a consultar por ID.
const claveListas="canasta-biobio.listas.v2";
const frecuencias={semanal:"Cada semana",quincenal:"Cada 15 días",mensual:"Cada mes"};
let misListas=[], listaActiva, ultimaVersion;
const hoyLista=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fechaLista=iso=>new Intl.DateTimeFormat("es-CL",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(iso));

function siguienteCiclo(inicio,frecuencia,hoy){
  const base=new Date(inicio), desde=new Date(hoy);
  if(frecuencia==="mensual"){
    // Anclar al día original para que enero 31 → febrero 28 → marzo 31.
    const mes=(a,m)=>new Date(Date.UTC(a,m,Math.min(base.getUTCDate(),new Date(Date.UTC(a,m+1,0)).getUTCDate())));
    let d=mes(desde.getUTCFullYear(),desde.getUTCMonth());
    if(d<=desde)d=mes(desde.getUTCFullYear(),desde.getUTCMonth()+1);
    return d.toISOString().slice(0,10);
  }
  const salto=(frecuencia==="semanal"?7:15)*86400000;
  return new Date(+base+(Math.floor((desde-base)/salto)+1)*salto).toISOString().slice(0,10);
}

function firmaLista(lineas,limite){
  return JSON.stringify([limite,lineas.map(l=>[l.id,l.cantidad]).sort()]);
}

function nuevaLista(nombre){
  return {id:crypto.randomUUID(),nombre,lineas:[],presupuesto:null,limite:"2",frecuencia:"",inicio:"",proxima:"",anterior:null};
}

function persistirListas(){
  listaActiva.lineas=lineasCanasta;
  try{
    if(ultimaVersion===undefined || localStorage.getItem(claveListas)!==ultimaVersion){
      avisoConflicto();
      return;
    }
    const nuevaVersion=JSON.stringify({activa:listaActiva.id,listas:misListas});
    localStorage.setItem(claveListas,nuevaVersion);
    ultimaVersion=nuevaVersion;
    el("aviso-guardado").hidden=true;
  }catch{
    el("aviso-guardado").hidden=false;
  }
}

function avisoConflicto(){
  const aviso=el("aviso-guardado");
  aviso.hidden=false;
  aviso.textContent="Hay otra versión guardada. Recarga para verla. Los cambios de esta pestaña no se guardarán.";
}

function cargarListas(){
  const valida=l=>l && typeof l.id==="string" && typeof l.nombre==="string" && Number.isSafeInteger(l.cantidad) && l.cantidad>0;
  const primera=nuevaLista("Mi lista de compras");
  misListas=[primera];
  listaActiva=primera;
  try{
    const version=localStorage.getItem(claveListas);
    const datos=JSON.parse(version??"null");
    if(version!==null){
      if(!Array.isArray(datos.listas)||!datos.listas.length||!datos.listas.every(l=>typeof l?.nombre==="string" && typeof l.id==="string" && Array.isArray(l.lineas)&&l.lineas.every(valida)))throw Error();
      misListas=datos.listas;
      listaActiva=misListas.find(l=>l.id===datos.activa)??misListas[0];
    }else{
      const anteriores=JSON.parse(localStorage.getItem(claveCanasta)??"[]");
      if(Array.isArray(anteriores))primera.lineas=anteriores.filter(valida);
      primera.presupuesto=leerPresupuesto(localStorage.getItem(clavePresupuesto)??"")||null;
      primera.limite=sessionStorage.getItem("canasta.limite")==="todas"?"todas":"2";
    }
    ultimaVersion=version;
  }catch{el("aviso-canasta").textContent="No se pudieron leer las listas guardadas."}
  lineasCanasta=listaActiva.lineas;
}

function pintarSelector(){
  const hoy=hoyLista(), selector=el("selector-listas");
  selector.replaceChildren(...misListas.map(l=>new Option(l.nombre+(l.proxima && l.proxima<=hoy?" · Pendiente":""),l.id)));
  selector.value=listaActiva.id;
  el("eliminar-lista").hidden=misListas.length===1;
  const pendientes=misListas.filter(l=>l.proxima && l.proxima<=hoy);
  const aviso=el("pendientes-lista");
  aviso.hidden=!pendientes.length;
  aviso.textContent=pendientes.length===1?"1 lista pendiente":pendientes.length+" listas pendientes";
  aviso.onclick=()=>{
    activarLista(pendientes[0]);
    el("canasta").showModal();
  };
  const l=listaActiva;
  el("ciclo-lista").hidden=!l.frecuencia;
  if(l.frecuencia){
    el("frecuencia-actual").textContent=frecuencias[l.frecuencia];
    el("siguiente-lista").textContent=(l.proxima<hoy?"Pendiente desde el ":l.proxima===hoy?"Hoy · ":"Próxima · ")+fechaLista(l.proxima);
    el("completar-lista").hidden=l.proxima>hoy;
  }
  el("abrir-canasta").title="Lista activa · "+l.nombre;
  el("cesta-movil").title=el("abrir-canasta").title;
}

function pintarComparacion(){
  const anterior=listaActiva.anterior, aviso=el("comparacion-lista");
  el("completar-lista").disabled=!lineasCanasta.length;
  aviso.hidden=!anterior;
  if(!anterior)return;
  const comparable=anterior.firma===firmaLista(lineasCanasta,listaActiva.limite);
  const delta=comparable && planActual && anterior.total!=null?planActual.total-anterior.total:null;
  aviso.textContent="Último ciclo · "+fechaLista(anterior.dia)+(anterior.total==null?" · Sin estimación":" · "+moneda.format(anterior.total));
  if(!comparable)aviso.textContent+=". Cambiaron los productos, cantidades o el límite de tiendas.";
  else if(delta!==null)aviso.textContent+=delta===0?" · Mismo total":" · "+moneda.format(Math.abs(delta))+(delta<0?" menos hoy":" más hoy");
}

function activarLista(lista){
  listaActiva=lista;
  lineasCanasta=lista.lineas;
  el("plan-limite").value=lista.limite;
  el("presupuesto").value=lista.presupuesto?.toLocaleString("es-CL")??"";
  el("aviso-canasta").textContent="";
  el("lineas-canasta").replaceChildren();
  el("resultado-plan").replaceChildren();
  el("canasta").querySelector(".canasta-cuerpo").scrollTop=0;
  persistirListas();
  pintarSelector();
  dibujarCanasta();
}

function iniciarMisListas(){
  cargarListas();
  el("plan-limite").value=listaActiva.limite;
  el("presupuesto").value=listaActiva.presupuesto?.toLocaleString("es-CL")??"";
  const editor=el("editor-lista"), form=el("datos-lista"),nombre=el("nombre-lista"),frecuencia=el("frecuencia-lista"),fecha=el("fecha-lista");
  let modo;
  el("selector-listas").onchange=e=>activarLista(misListas.find(l=>l.id===e.target.value));
  function mostrarFecha(){
    fecha.parentElement.hidden=!frecuencia.value;
    fecha.disabled=!frecuencia.value;
    if(frecuencia.value&&!fecha.value)fecha.value=hoyLista();
  }
  frecuencia.onchange=mostrarFecha;
  nombre.oninput=()=>nombre.setCustomValidity("");
  for(const [accion,titulo] of Object.entries({nueva:"Nueva lista",editar:"Editar lista",duplicar:"Duplicar lista"})){
    el(accion+"-lista").onclick=()=>{
      modo=accion;
      el("titulo-editor").textContent=titulo;
      nombre.setCustomValidity("");
      nombre.value=modo==="editar"?listaActiva.nombre:modo==="duplicar"?listaActiva.nombre.slice(0,32)+" (copia)":"";
      frecuencia.value=modo==="editar"?listaActiva.frecuencia:"";
      fecha.value=modo==="editar"?listaActiva.proxima:"";
      mostrarFecha();
      editor.showModal();
      nombre.select();
    };
  }
  el("cancelar-editor").onclick=()=>editor.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const texto=nombre.value.trim().replace(/\s+/g," ");
    const l=modo==="editar"?listaActiva:nuevaLista(texto);
    if(!texto||misListas.some(t=>t!==l&&t.nombre.toLocaleLowerCase("es")===texto.toLocaleLowerCase("es"))){
      nombre.setCustomValidity(texto?"Ya tienes una lista con ese nombre.":"Escribe un nombre.");
      nombre.reportValidity();return;
    }
    if(modo==="duplicar"){
      l.lineas=listaActiva.lineas.map(p=>({...p}));
      l.presupuesto=listaActiva.presupuesto;
      l.limite=listaActiva.limite;
    }
    l.nombre=texto;
    if(l.frecuencia!==frecuencia.value || l.proxima!==fecha.value){
      l.frecuencia=frecuencia.value;
      l.inicio=l.proxima=l.frecuencia?fecha.value:"";
    }
    if(modo!=="editar")misListas.push(l);
    editor.close();
    activarLista(l);
  };
  const dialogo=el("confirmar-lista");
  el("volver-lista").onclick=()=>dialogo.close();
  el("eliminar-lista").onclick=()=>{
    if(misListas.length<2)return;
    el("titulo-confirmar-lista").textContent="¿Eliminar esta lista?";
    el("detalle-confirmar-lista").textContent="Se eliminarán «"+listaActiva.nombre+"», sus productos y su programación. Las otras listas se conservarán.";
    el("aceptar-lista").textContent="Eliminar";
    el("aceptar-lista").onclick=()=>{
      misListas=misListas.filter(l=>l!==listaActiva);
      dialogo.close();activarLista(misListas[0]);
    };
    dialogo.showModal();
  };
  el("completar-lista").onclick=()=>{
    const l=listaActiva,hoy=hoyLista();
    if(!l.frecuencia||l.proxima>hoy||!l.lineas.length)return;
    const proxima=siguienteCiclo(l.inicio,l.frecuencia,hoy);
    el("titulo-confirmar-lista").textContent="¿Completar este ciclo?";
    el("detalle-confirmar-lista").textContent=(planActual?"Se guardará la estimación de "+moneda.format(planActual.total)+". ":"Faltan precios. Este ciclo quedará sin estimación. ")+"Conservaremos tus productos y cantidades para el "+fechaLista(proxima)+".";
    el("aceptar-lista").textContent="Completar ciclo";
    el("aceptar-lista").onclick=()=>{
      l.anterior={dia:hoy,total:planActual?.total??null,firma:firmaLista(l.lineas,l.limite)};
      l.proxima=proxima;
      dialogo.close();persistirListas();pintarSelector();pintarComparacion();
    };
    dialogo.showModal();
  };
  pintarSelector();
  window.addEventListener("storage",e=>{
    if(e.key===claveListas && e.newValue!==ultimaVersion)avisoConflicto();
  });
  let ultimaFecha=hoyLista();
  setInterval(()=>{const hoy=hoyLista();if(hoy!==ultimaFecha){ultimaFecha=hoy;pintarSelector()}},60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)pintarSelector()});
}

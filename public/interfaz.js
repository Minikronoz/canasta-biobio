const marcasElegidas=new Set();
const cadenaDe=o=>o.replace(/-web$/,"");
const parametros=new URLSearchParams(location.search);
let catalogoAbierto=parametros.has("catalogo")||parametros.has("ofertas");
let marcasPosibles=[];
// "coca cola" encuentra Coca-Cola y "watts", Watt's.
const textoMarca=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");

function recientes(){
  try{return JSON.parse(localStorage.getItem("busquedas")||"[]").filter(x=>typeof x==="string").slice(0,5)}catch{return []}
}
function recordar(valor){
  valor=valor.trim();
  if(valor)try{localStorage.setItem("busquedas",JSON.stringify([valor,...recientes().filter(x=>x.toLowerCase()!==valor.toLowerCase())].slice(0,5)))}catch{}
}
function sugerencias(d={}){
  if(!permitirLista||document.activeElement!==campo)return;
  const historial=!campo.value.trim();
  const opciones=new Map();
  if(historial){
    for(const nombre of recientes())opciones.set(nombre,{marca:"Reciente"});
    if(opciones.size)opciones.set("Borrar búsquedas recientes",{borrar:true});
  }else{
    for(const n of (d.sugerencias||[]).slice(0,4))opciones.set(n,{});
    const prefijo=textoMarca(campo.value);
    if(prefijo.length>=2){
      const marcas=(d.marcas||[]).filter(m=>textoMarca(m).startsWith(prefijo)).slice(0,2);
      for(const m of marcas)opciones.set(m,{marca:"Marca"});
    }
    for(const p of d.ejemplos||[])if(p.nombre.length<=campo.maxLength)opciones.set(p.nombre,p);
  }
  if(!opciones.size){cerrarLista();return}
  listaSugerencias.replaceChildren(...Array.from(opciones,([nombre,p],i)=>{
    const li=nodo("li");
    li.id="sugerencia-"+i;
    li.setAttribute("role","option");
    li.setAttribute("aria-selected","false");
    if(p.imagen){
      const img=nodo("img");
      img.src=p.imagen;img.alt="";img.onerror=()=>img.remove();li.append(img);
    }
    const titulo=nodo("span",nombre);
    if(p.marca)titulo.append(nodo("small",p.marca));
    li.append(titulo);
    li.onpointerdown=e=>e.preventDefault();
    li.onclick=()=>{
      if(!p.borrar)return elegir(nombre);
      try{localStorage.removeItem("busquedas")}catch{}
      cerrarLista();
    };
    return li;
  }));
  opcion=-1;
  listaSugerencias.hidden=false;
  campo.setAttribute("aria-expanded","true");
}

function pintarMarcas(datos){
  marcasPosibles=datos;
  // Un enlace antiguo puede traer otra escritura de la misma marca.
  for(const m of [...marcasElegidas]){
    const actual=!datos.includes(m)&&datos.find(d=>textoMarca(d)===textoMarca(m));
    if(actual){marcasElegidas.delete(m);marcasElegidas.add(actual)}
  }
  const filtro=textoMarca(el("marca").value);
  const caja=el("marcas");
  const foco=caja.contains(document.activeElement)?document.activeElement.value:null;
  const opciones=[...new Set([...marcasElegidas,...datos])].filter(m=>textoMarca(m).includes(filtro));
  caja.replaceChildren(...opciones.map(m=>{
    const label=nodo("label"),check=nodo("input");
    check.type="checkbox";check.value=m;check.checked=marcasElegidas.has(m);
    check.oninput=()=>check.checked?marcasElegidas.add(m):marcasElegidas.delete(m);
    label.append(check,m);
    return label;
  }));
  if(!opciones.length)caja.textContent="Sin marcas coincidentes";
  if(foco)Array.from(caja.querySelectorAll("input")).find(x=>x.value===foco)?.focus({preventScroll:true});
}
function extrasActivos(){
  return ["desdePrecio","hastaPrecio","disponible"].filter(id=>el(id).type==="checkbox"?el(id).checked:el(id).value!=="");
}
function aplicarExtras(q){
  for(const marca of marcasElegidas)q.append("marcas",marca);
  for(const id of extrasActivos())q.set(id,el(id).type==="checkbox"?"1":el(id).value);
  const a=el("desdePrecio"),b=el("hastaPrecio");
  el("error-rango").textContent=!a.validity.valid||!b.validity.valid?"Usa pesos enteros desde cero.":a.valueAsNumber>b.valueAsNumber?"El máximo debe ser igual o mayor al mínimo.":"";
  el("listo").disabled=!!el("error-rango").textContent;
  el("listo").textContent="Buscando…";
  const chips=el("chips");
  chips.replaceChildren();
  function quitar(texto,fn){
    const btn=nodo("button",texto+" ×");
    btn.onclick=()=>{fn();pagina=1;mostrar()};
    chips.append(btn);
  }
  for(const m of marcasElegidas)quitar(m,()=>marcasElegidas.delete(m));
  for(const id of extrasActivos()){
    const c=el(id);
    quitar(c.type==="checkbox"?c.parentNode.textContent:(c===a?"Desde ":"Hasta ")+moneda.format(c.value),()=>{if(c.type==="checkbox")c.checked=false;else c.value=""});
  }
  for(const id of ["formato","detector","cobertura",...filtrosSeccion]){
    const c=el(id);
    if(c.selectedIndex>0)quitar(c.selectedOptions[0].textContent,()=>{c.selectedIndex=0;if(id==="detector" && el("orden").value==="descuento")el("orden").value="comparables"});
  }
  const checks=[...el("tiendas").querySelectorAll("label:not([hidden]) input")];
  const activas=checks.filter(c=>c.checked);
  if(activas.length<checks.length)quitar(activas.filter(c=>!c.disabled).map(c=>c.parentNode.textContent).join(", ")||"Sin tiendas",()=>checks.forEach(c=>c.checked=true));
}
function ilustrar(btn,k){
  const plantilla=["bebidas","cervezas"].includes(k)?(k==="cervezas"?"cerveza":k):"frescos";
  if(plantilla==="frescos"&&!Object.hasOwn(seccionesFrescas,k))return;
  const svg=el("cabecera-"+plantilla).content.querySelector("svg").cloneNode(true);
  for(const g of svg.querySelectorAll("[data-categoria]"))if(g.dataset.categoria!==k)g.remove();
  svg.classList.add("dibujo");btn.prepend(svg);
}
function accesosTiendas(activas){
  if(enSeccion)return;
  const vistas=new Set();
  for(const [origen,nombre] of activas){
    const clave=cadenaDe(origen);
    if(vistas.has(clave))continue;
    vistas.add(clave);
    const btn=nodo("button",({"jumbo":"Jumbo","santa-isabel":"Santa Isabel"})[clave]||nombre||tiendas[origenes.indexOf(origen)].split(" ·")[0]);
    btn.dataset.cadena=clave;
    btn.onclick=()=>{
      for(const c of el("tiendas").querySelectorAll("input"))c.checked=cadenaDe(c.value)===clave;
      catalogoAbierto=true;pagina=1;mostrar();window.scrollTo(0,0);
    };
    el("accesos").append(btn);
  }
}
async function resumenBasicos(){
  const {fechas,basicos,tiendas}=await (await fetch("/api/referencia?canasta=universal")).json();
  const hoy=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago"}).format(new Date());
  const ayer=new Date(Date.parse(hoy)-86400000).toISOString().slice(0,10);
  const dia=tiendas.some(t=>t.precios.some(p=>p.dia===hoy&&p.precio>0))?hoy:ayer;
  const totales=[];
  for(const t of tiendas){
    const precios=new Map(t.precios.filter(p=>p.dia===dia&&p.precio>0).map(p=>[p.item,p.precio]));
    if(precios.size===basicos.length)totales.push({nombre:t.nombre,total:[...precios.values()].reduce((a,b)=>a+b,0)});
  }
  const minimo=Math.min(...totales.map(t=>t.total));
  const mejores=totales.filter(t=>t.total===minimo);
  el("ultimo-total").textContent=mejores.length
    ? moneda.format(minimo)+" en "+(mejores.length===1?mejores[0].nombre:mejores.length+" tiendas")+" · "+fechaBreve(dia)
    : "Consulta la cobertura por tienda";
}
function ofertasInicio(filas){
  el("minimos").replaceChildren(...filas.map(f=>{
    registrar(f.completas);
    return tarjeta(f,new Set(origenes));
  }));
  el("oportunidades").hidden=!filas.length;
}
function finalizarVista(d,q){
  reflejarConsulta(q,d);
  document.body.classList.add("cargada");
  el("listo").textContent=d.total===1?"Ver 1 resultado":"Ver "+d.total.toLocaleString("es-CL")+" resultados";
  el("corregida").replaceChildren();
  if(d.correccion){
    const b=nodo("button",d.correccion.replace(/(\d+)(g|ml)\b/g,"$1 $2"));
    b.onclick=()=>elegir(d.correccion);
    el("corregida").append("Resultados para ",b);
  }

}
function iniciarInterfaz(){
  restaurarConsulta();
  const barra=document.querySelector(".brand");
  barra.querySelector(".menu").before(document.querySelector(".busqueda"));
  barra.lastElementChild.before(el("favoritos"));
  campo.oninput=el("filtros").oninput;
  campo.onfocus=()=>{if(!campo.value){permitirLista=true;sugerencias()}};
  campo.onclick=()=>{if(!campo.value){permitirLista=true;sugerencias()}};
  el("marca").oninput=e=>{e.stopPropagation();pintarMarcas(marcasPosibles)};
  el("cerrar-panel").onclick=()=>abrirFiltros(false);
  el("opciones").onclose=()=>el("alternar").setAttribute("aria-expanded","false");
  if(parametros.has("ofertas")){el("detector").value="ofertas";el("orden").value="descuento"}
  function vista(lista){
    el("lista").classList.toggle("vertical",lista);
    el("lista-filas").setAttribute("aria-pressed",String(lista));
    el("grilla").setAttribute("aria-pressed",String(!lista));
  }
  let filas=matchMedia("(max-width:650px)").matches;
  try{const v=localStorage.getItem("vista");if(v)filas=v==="lista-filas"}catch{}
  vista(filas);
  for(const id of ["lista-filas","grilla"])el(id).onclick=()=>{
    vista(id==="lista-filas");
    try{localStorage.setItem("vista",id)}catch{}
  };
}

// La URL solo conserva filtros públicos. Las listas personales nunca se serializan.
let canalesIniciales=null;
function restaurarConsulta(){
  if(!enSeccion&&parametros.get("categoria")==="botilleria")location.replace("/bar"+location.search);
  soloFav=parametros.get("favoritos")==="1";
  campo.value=(parametros.get("buscar")||"").slice(0,120);
  pagina=Math.max(1,Math.min(100000,parseInt(parametros.get("pagina"),10)||1));
  if(!enSeccion && ["despensa","botilleria","frutas","panaderia","mascotas","higiene","snacks","bebe","hogar","huevos","postres","preparados","vegetales","refrigerados"].includes(parametros.get("categoria")))categoria=parametros.get("categoria");
  if(parametros.has("tiendas"))canalesIniciales=new Set(parametros.get("tiendas").split(",").map(o=>o==="hualpen"?"jumbo-web":o==="collao"?"santa-isabel-web":o));
  for(const id of ["desdePrecio","hastaPrecio"]){
    const valor=parametros.get(id);
    if(/^\d{1,10}$/.test(valor))el(id).value=valor;
  }
  for(const id of ["disponible"])el(id).checked=parametros.get(id)==="1";
  for(const id of ["formato","orden","cobertura","detector",...filtrosSeccion]){
    const valor=parametros.get(id);
    if(!valor)continue;
    if(id==="formato" && /^(g|ml|un|envase):[0-9.:]{1,25}$/.test(valor))el(id).add(new Option(etiquetaFormato(valor),valor));
    if(id==="pack" && /^\d{1,3}$/.test(valor))el(id).add(new Option(valor,valor));
    if([...el(id).options].some(o=>o.value===valor))el(id).value=valor;
  }
  for(const m of parametros.getAll("marcas"))if(m.length<=100)marcasElegidas.add(m);
  el("compartir-busqueda").onclick=async()=>{
    const aviso=el("mensaje-enlace");
    try{await navigator.clipboard.writeText(location.href);aviso.textContent="Enlace copiado con los filtros seleccionados."}
    catch{aviso.textContent="Copia la dirección desde el navegador."}
  };
  el("reiniciar").onclick=()=>el("limpiar").click();
}
function restaurarCanales(){
  if(canalesIniciales){
    for(const c of el("tiendas").querySelectorAll("input"))c.checked=!c.parentNode.hidden&&canalesIniciales.has(c.value);
    canalesIniciales=null;
  }
  aplicarExtras(new URLSearchParams());
  contarFiltros();
}
function reflejarConsulta(q,d){
  const inicio=q.has("portada");
  const url=new URL(location.pathname,location.origin);
  const params=url.searchParams;
  if(!inicio){
    if(!enSeccion)params.set("catalogo","1");
    if(soloFav)params.set("favoritos","1");
    for(const [k,v] of q){
      if(["ids","pagina","tiendas"].includes(k)||!v||k==="categoria"&&enSeccion||k==="cobertura"&&v==="todos")continue;
      if(k==="orden"&&v===([...el("orden").options].find(o=>o.defaultSelected)?.value??"comparables"))continue;
      params.append(k,v);
    }
    const checks=[...el("tiendas").querySelectorAll("label:not([hidden]) input")];
    if(checks.some(c=>!c.checked))params.set("tiendas",checks.filter(c=>c.checked).map(c=>c.value).join(","));
    if(!soloFav && d.pagina>1)params.set("pagina",String(d.pagina));
  }
  if(location.href!==url.href)history.replaceState(null,"",url);
  el("titulo-catalogo").hidden=inicio||enSeccion;
  el("titulo-catalogo").textContent=soloFav?"Favoritos":"Catálogo";
  const enlace=document.querySelector('.brand .menu');
  if(!inicio&&!soloFav)enlace.setAttribute("aria-current","page");
  else enlace.removeAttribute("aria-current");
  el("compartir-busqueda").hidden=inicio||soloFav;
  el("mensaje-enlace").textContent="";
  el("sin-resultados").hidden=inicio||!!d.total;
  el("lista").setAttribute("aria-busy","false");
  if(!enSeccion)document.title=(inicio?"Compara precios":soloFav?"Favoritos":campo.value.trim()||"Catálogo")+" · Canasta Biobío";
}

const el = id => document.getElementById(id);
const clp = new Intl.NumberFormat("es-CL", {style:"currency",currency:"CLP"});
const fecha = new Intl.DateTimeFormat("es-CL", {dateStyle:"short",timeStyle:"short",timeZone:"America/Santiago"});
const estados = {publicado:"Precio web · Stock local sin confirmar",disponible:"Disponible",agotado:"Agotado",desconocida:"Sin confirmar"};
const normalizar = texto => texto.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
let productos = [], pagina = 1, carga = 0, mensaje = "";
function mostrar() {
  const q = normalizar(el("buscar").value.trim());
  const items = productos.filter(p => normalizar(p.nombre+" "+(p.marca??"")).includes(q) && (!el("stock").value || p.disponibilidad===el("stock").value));
  if (el("orden").value==="precio") items.sort((a,b)=>(a.precio??Infinity)-(b.precio??Infinity));
  const paginas = Math.max(1,Math.ceil(items.length/24));
  pagina = Math.min(pagina,paginas);
  el("estado").textContent = mensaje || (items.length ? items.length.toLocaleString("es-CL")+" productos" : "Sin productos para esta selección.");
  el("lista").replaceChildren();
  for (const p of items.slice((pagina-1)*24,pagina*24)) {
    const ficha = el("tarjeta").content.cloneNode(true), sel = s => ficha.querySelector(s);
    if (p.imagen) sel("img").src=p.imagen;
    sel("small").textContent=p.marca; sel("a").textContent=p.nombre; sel("a").href=p.url;
    sel("strong").textContent=p.precio==null?"Sin precio":clp.format(p.precio);
    sel(".stock").textContent=estados[p.disponibilidad]; sel("time").dateTime=p.observadoEn;
    sel("time").textContent="Visto el "+fecha.format(new Date(p.observadoEn));
    el("lista").append(ficha);
  }
  el("pagina").textContent=items.length ? pagina+" de "+paginas : "";
  el("anterior").disabled=pagina===1; el("siguiente").disabled=pagina>=paginas;
}
async function cargar(){
  const id=++carga; productos=[]; pagina=1; mensaje="Cargando catálogo…"; mostrar();
  try {
    const r=await fetch("/api/productos?origen="+el("origen").value);
    if(!r.ok) throw new Error();
    const datos=await r.json();
    if(id!==carga)return;
    productos=datos; mensaje="";
  } catch { if(id!==carga)return; mensaje="No se pudo cargar el catálogo. Intenta recargar la página."; }
  mostrar();
}
el("filtros").onsubmit=e=>e.preventDefault();
const origenInicial = new URLSearchParams(location.search).get("origen");
if (Array.from(el("origen").options).some(opcion => opcion.value === origenInicial)) {
  el("origen").value = origenInicial;
}
el("origen").onchange = cargar;
for(const id of ["stock","orden","buscar"]) el(id).oninput=()=>{pagina=1;mostrar()};
el("anterior").onclick=()=>{pagina--;mostrar()};
el("siguiente").onclick=()=>{pagina++;mostrar()};
cargar();

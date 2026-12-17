const $=id=>document.getElementById(id);
const pesos=new Intl.NumberFormat("es-CL",{maximumFractionDigits:0});
const dinero=n=>"$"+pesos.format(n);
const cantidad=n=>n.toLocaleString("es-CL",{maximumFractionDigits:3});
let consultaResumen=0;
const clave="canasta-alvi-v1",seleccion=new Map(),productos=new Map();
const nombres={botilleria:"Botillería",despensa:"Despensa",lacteos:"Lácteos",refrigerados:"Refrigerados",quesos:"Quesos",cecinas:"Cecinas",carnes:"Carnes",bebidas:"Bebidas y licores",limpieza:"Limpieza",frutas:"Frutas y verduras",higiene:"Higiene",mascotas:"Mascotas",panaderia:"Panadería",congelados:"Congelados",snacks:"Dulces y snacks",hogar:"Hogar",bebe:"Bebé"};
function nodo(tag,txt,clase){
  const n=document.createElement(tag);
  if(txt!=null)n.textContent=txt;
  if(clase)n.className=clase;
  return n;
}
function fila(titulo,valor){
  const f=nodo("div",null,"precio");
  f.append(nodo("span",titulo),nodo("b",valor));return f;
}
function precio(p,n){
  const tramo=p.mayorista.tramos.findLast(t=>t.desde<=n);
  const unitario=tramo?.precio??p.precio;
  return {tramo,unitario,total:n*unitario,ahorro:(p.socio-unitario)*n};
}
function actualizar(){
  $("abrir").textContent="Mi cálculo · "+seleccion.size;
  try{localStorage.setItem(clave,JSON.stringify([...seleccion]))}catch{}
}
try{
  for(const [id,n] of JSON.parse(localStorage.getItem(clave)??"[]")){
    if(/^[a-f0-9]{24}$/.test(id)&&Number.isInteger(n)&&n>0&&n<=999&&seleccion.size<100)seleccion.set(id,n);
  }
}catch{}
actualizar();
function tarjeta(p){
  productos.set(p.id,p);
  const card=nodo("article"),cab=nodo("div",null,"cabecera"),titulo=nodo("div"),link=nodo("a",p.nombre);
  link.href=p.url;link.target="_blank";link.rel="noopener noreferrer";
  titulo.append(nodo("small",p.marca||"Alvi"),link);
  if(p.imagen){
    const img=nodo("img");img.alt="";img.src=p.imagen;img.loading="lazy";img.referrerPolicy="no-referrer";
    img.onerror=()=>img.remove();cab.append(img);
  }
  cab.append(titulo);
  const niveles=nodo("div",null,"niveles");
  niveles.append(fila("Regular",dinero(p.precio)+" c/u"));
  const rows=p.mayorista.tramos.map(t=>fila("Socio desde "+t.desde+(t.desde===1?" envase":" envases"),dinero(t.precio)+" c/u"));
  niveles.append(...rows);
  const zona=nodo("div","Envases", "cantidad"),controles=nodo("div"),menos=nodo("button","−"),mas=nodo("button","+"),input=nodo("input");
  input.type="number";input.min=1;input.max=999;input.inputMode="numeric";input.value=seleccion.get(p.id)??p.minimo;
  for(const [b,txt] of [[menos,"Restar"],[mas,"Sumar"],[input,"Cantidad de"]])b.setAttribute("aria-label",txt+" envases de "+p.nombre);
  controles.append(menos,input,mas);zona.append(controles);
  const costo=nodo("div",null,"costo"),guardar=nodo("button",null,"agregar");
  costo.setAttribute("aria-live","polite");
  function pintar(){
    const n=Math.min(999,Math.max(1,Math.trunc(Number(input.value))||1));
    input.value=n;menos.disabled=n===1;mas.disabled=n===999;
    const {tramo,unitario,total,ahorro}=precio(p,n),m=p.mayorista.medida;
    rows.forEach((r,i)=>r.classList.toggle("activo",p.mayorista.tramos[i]===tramo));
    costo.replaceChildren(nodo("strong",dinero(total)+" en total"));
    costo.append(nodo("small",m?cantidad(m.cantidad*n)+" "+m.unidad+" en total · "+dinero(unitario/m.cantidad)+" / "+m.unidad:dinero(unitario)+" / envase"));
    costo.append(nodo("div",ahorro>0?"Ahorras "+dinero(ahorro)+" por volumen":"Descuento por volumen desde "+p.minimo,"ahorro"));
    costo.append(nodo("small","Ahorro por ser socio · "+dinero((p.precio-p.socio)*n)));
    guardar.textContent=seleccion.has(p.id)?seleccion.get(p.id)===n?"Ver en mi cálculo":"Actualizar cantidad":"Agregar a mi cálculo";
  }
  menos.onclick=()=>{input.stepDown();pintar()};mas.onclick=()=>{input.stepUp();pintar()};
  input.onchange=pintar;input.oninput=()=>{if(input.valueAsNumber>=1)pintar()};
  guardar.onclick=()=>{
    pintar();
    if(seleccion.get(p.id)===Number(input.value))return abrir();
    if(seleccion.size>=100&&!seleccion.has(p.id)){alert("Tu cálculo admite 100 productos.");return}
    seleccion.set(p.id,Number(input.value));actualizar();pintar();
  };
  pintar();card.append(cab,niveles,zona,costo,guardar);
  return card;
}
let pagina=1,paginas=1,pendiente,espera;
async function pedir(q,signal){
  const r=await fetch("/api/mayorista?"+q,{signal});
  if(!r.ok)throw Error();
  return r.json();
}
async function cargar(){
  pendiente?.abort();pendiente=new AbortController();
  const q=new URLSearchParams({pagina});
  for(const id of ["categoria","buscar","unidad","maximo","orden"])if($(id).value)q.set(id,$(id).value);
  $("estado").textContent="Consultando precios…";
  try{
    const d=await pedir(q,pendiente.signal);
    if($("categoria").options.length===1)for(const k of d.categorias.sort())$("categoria").add(new Option(nombres[k]??k,k));
    $("lista").replaceChildren(...d.items.map(tarjeta));
    pagina=d.pagina;paginas=d.paginas;
    $("pagina").textContent=pagina+" de "+paginas;
    $("antes").disabled=pagina===1;$("siguiente").disabled=pagina>=paginas;
    $("estado").textContent=d.total?pesos.format(d.total)+" productos · "+(d.ayer?"Ayer · ":"")+d.dia.split("-").reverse().join("/"):"Sin tramos vigentes para esta selección.";
  }catch(e){if(e.name!=="AbortError"){$("estado").textContent="No pudimos consultar los precios. Vuelve a intentarlo.";$("lista").replaceChildren()}}
}
async function abrir(){
  const consulta=++consultaResumen;
  const d=$("resumen");if(!d.open)d.showModal();
  $("lineas").textContent="Actualizando tramos…";$("totales").replaceChildren();
  try{
    const cotizacion=seleccion.size?await pedir(new URLSearchParams({ids:[...seleccion.keys()].join(",")})):{items:[]};
    const items=cotizacion.items;
    if(consulta!==consultaResumen)return;
    const porId=new Map(items.map(p=>[p.id,p]));
    let total=0,volumen=0,socio=0,faltan=0;
    $("lineas").replaceChildren();
    for(const [id,n] of seleccion){
      const p=porId.get(id),f=nodo("div",null,"linea"),t=nodo("span",p?.nombre??productos.get(id)?.nombre??"Producto sin tramo vigente");
      if(p){
        const calc=precio(p,n);total+=calc.total;volumen+=calc.ahorro;socio+=(p.precio-p.socio)*n;
        t.append(nodo("small",n+" × "+dinero(calc.unitario)));
        f.append(t,nodo("b",dinero(calc.total)));
      }else{faltan++;t.append(nodo("small","Sin precio vigente · Excluido"));f.append(t)}
      const quitar=nodo("button","Quitar");quitar.onclick=()=>{seleccion.delete(id);actualizar();abrir();cargar()};
      f.append(quitar);$("lineas").append(f);
    }
    $("totales").replaceChildren(nodo("strong",seleccion.size?(faltan?"Subtotal ":"Total ")+dinero(total):"Agrega productos para empezar."));
    if(cotizacion.ayer)$("totales").append(nodo("small","Estimación con precios de ayer"));
    if(seleccion.size)$("totales").append(fila("Ahorro por ser socio",dinero(socio)),fila("Ahorro adicional por volumen",dinero(volumen)),fila("Ahorro frente al regular",dinero(socio+volumen)));
  }catch{if(consulta!==consultaResumen)return;$("lineas").textContent="No pudimos confirmar los precios. Inténtalo nuevamente."}
}
$("abrir").onclick=abrir;$("cerrar").onclick=$("volver").onclick=()=>$("resumen").close();
$("filtros").onsubmit=e=>e.preventDefault();
$("filtros").oninput=e=>{
  $("orden").querySelector('[value="medida"]').disabled=!$("unidad").value;
  if(e.target===$("unidad"))$("orden").value=$("unidad").value?"medida":"";
  pagina=1;clearTimeout(espera);espera=setTimeout(cargar,e.target===$("buscar")?260:0);
};
$("limpiar").onclick=()=>{$("filtros").reset();$("unidad").dispatchEvent(new Event("input",{bubbles:true}))};
for(const [id,delta] of [["antes",-1],["siguiente",1]])$(id).onclick=()=>{pagina=Math.max(1,Math.min(paginas,pagina+delta));cargar();$("estado").scrollIntoView()};
cargar();

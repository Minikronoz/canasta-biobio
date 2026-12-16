const elemento=id=>document.getElementById(id);
const dinero=new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"}).format;
function crear(tag,texto){
  const n=document.createElement(tag);
  if(texto!=null)n.textContent=texto;
  return n;
}
const categoria=elemento("categoria-ranking"), filtros=elemento("cadenas-ranking");
const estado=elemento("estado-ranking"), resumen=elemento("resumen-ranking");
const auto=elemento("automatico"), mas=elemento("mas-ranking");
const urlInicial=new URLSearchParams(location.search);
let manual=urlInicial.has("tiendas"),turno=0;
const elegidas=()=>Array.from(filtros.querySelectorAll("input:checked"),c=>c.value);
function iniciar(d){
  categoria.replaceChildren(...Object.entries(d.categorias).map(([valor,nombre])=>new Option(nombre,valor)));
  categoria.disabled=false;
  for(const [o,nombre] of d.tiendas){
    const label=crear("label"), check=crear("input");
    check.type="checkbox";check.value=o;
    label.append(check,nombre);
    filtros.append(label);
  }
  categoria.onchange=()=>{manual=false;cargar()};
  filtros.onchange=()=>{manual=true;cargar()};
  auto.onclick=()=>{manual=false;cargar()};
}
function dibujar(d){
  categoria.value=d.categoria;
  filtros.querySelectorAll("input").forEach((c,i)=>c.checked=d.ids.includes(i));
  const titulo=d.categorias[d.categoria], cantidad=d.productos.length;
  const nombre=i=>d.tiendas[i][1], precio=i=>d.posiciones[i].total;
  elemento("nombre-ranking").textContent=titulo;
  elemento("fecha-ranking").textContent="Precios web · "+d.dia.split("-").reverse().join("/");
  const valido=d.posiciones.length>0;
  elemento("tabla-ranking").hidden=!valido;
  const cobertura=elemento("cobertura-ranking");
  const fuera=d.tiendas.filter((_,i)=>!d.ids.includes(i)).map(t=>t[1]);
  cobertura.textContent=(manual?"Selección manual":"Selección automática")+" · "+d.ids.length+" de "+d.tiendas.length+" tiendas. "+
    (fuera.length?"Fuera de esta comparación: "+fuera.join(", ")+". ":"")+"Puedes cambiar las tiendas arriba.";
  if(valido){
    const minimo=precio(0),diferencia=precio(d.posiciones.length-1)-minimo;
    const lideres=d.posiciones.filter(t=>t.total===minimo).map(t=>nombre(t.i));
    elemento("etiqueta-ganador").textContent=(lideres.length===1?"Menor total":"Empate en el menor total")+" · "+cantidad+" productos";
    elemento("ganador").textContent=lideres.join(" y ");
    elemento("precio-ganador").textContent=dinero(minimo);
    elemento("brecha").textContent=diferencia?dinero(diferencia)+" menos que el total más alto.":"Todas las tiendas suman lo mismo.";
    elemento("puestos").replaceChildren(...d.posiciones.map(({i,total})=>{
      const li=crear("li"),puesto=d.posiciones.findIndex(t=>t.total===total)+1;
      li.classList.toggle("lider",puesto===1);
      const j=d.ids.indexOf(i);
      const minimos=d.productos.filter(p=>p.precios[j]===Math.min(...p.precios)).length;
      const cadena=crear("div"),importe=crear("div");
      cadena.append(crear("strong",nombre(i)),crear("small","Mínimo en "+minimos+" de "+cantidad));
      importe.append(crear("b",dinero(total)),crear("small",puesto===1?"Menor total":"+"+dinero(total-minimo)));
      li.append(crear("span",puesto+"°"),cadena,importe);
      return li;
    }));
  }
  estado.textContent=valido?"":"Hay "+cantidad+(cantidad===1?" producto común":" productos comunes")+" con precio hoy en estas tiendas. Se necesitan "+d.minimo+" para ordenar los totales. Prueba con menos tiendas u otra categoría.";
  const lista=elemento("precios-ranking");
  lista.replaceChildren();
  elemento("muestra-ranking").hidden=!cantidad;
  let vistos=0;
  function agregar(){
    for(const producto of d.productos.slice(vistos,vistos+8)){
      const fila=crear("article");
      fila.append(crear("h3",producto.nombre));
      const importes=crear("div");
      for(const [j,valor] of producto.precios.entries()){
        const par=crear("div");
        par.append(crear("small",nombre(d.ids[j])),crear("b",dinero(valor)));
        if(valor===Math.min(...producto.precios)){
          par.className="economico";par.append(crear("small","Mínimo"));
        }
        importes.append(par);
      }
      fila.append(importes);
      lista.append(fila);vistos++;
    }
    elemento("cantidad-ranking").textContent=vistos+" de "+cantidad;
    mas.hidden=vistos>=cantidad;
  }
  agregar();mas.onclick=agregar;
  const ruta=d.categoria==="refrescos"?"bebidas":d.categoria;
  elemento("ir-categoria").href=["despensa","botilleria","frutas","panaderia","higiene","mascotas","snacks","bebe","hogar","huevos","postres","preparados","vegetales","refrigerados"].includes(ruta)?"/?catalogo=1&categoria="+ruta:"/"+ruta;
  resumen.hidden=false;
}
async function cargar(inicial=false){
  const actual=++turno;
  const q=new URLSearchParams({categoria:inicial?urlInicial.get("categoria")||"despensa":categoria.value});
  auto.hidden=!manual;
  resumen.hidden=true;
  elemento("reintentar-ranking").hidden=true;
  if(manual){
    const tiendas=inicial?urlInicial.get("tiendas").split(","):elegidas();
    if(!inicial && tiendas.length<2){history.replaceState(null,"","?"+q);estado.textContent="Elige al menos dos supermercados para comparar.";return}
    q.set("tiendas",tiendas.join(","));
  }
  estado.textContent="Comparando precios web…";
  try{
    const r=await fetch("/api/ranking?"+q);
    if(actual!==turno)return;
    if(inicial&&r.status===400){manual=false;urlInicial.delete("categoria");return cargar(true)}
    if(!r.ok)throw Error();
    const datos=await r.json();
    if(actual!==turno)return;
    if(inicial)iniciar(datos);
    dibujar(datos);
    history.replaceState(null,"","?"+q);
  }catch{
    if(actual!==turno)return;
    estado.textContent="No se pudo consultar el ranking.";
    elemento("reintentar-ranking").hidden=false;
    elemento("reintentar-ranking").onclick=()=>cargar(inicial);
  }
}
cargar(true);

import {normal,categoriaBar,volumenBar} from "/motor/bar.js";
const el=id=>document.getElementById(id);
const dinero=new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"});
const clp=x=>dinero.format(Math.round(x));
const crear=(tag,texto)=>{const n=document.createElement(tag);if(texto)n.textContent=texto;return n};
const q=new URLSearchParams(location.search);
const tipos=["Todo","Gin","Ron","Whisky","Vodka","Pisco","Tequila","Vinos","Cervezas","Espumantes","Preparados","Otros licores","Brandy","Cognac","Jerez","Combos"];
const fecha=dia=>dia.split("-").reverse().join("/");
let tipo=tipos.find(t=>normal(t)===normal(q.get("tipo")||""))??(q.get("buscar")?"Todo":"Gin");
let filas=[],grupos=[],limite=0;
function link(p,texto){
  const a=crear("a",texto+" ↗");
  a.href=p.url;a.target="_blank";a.rel="noopener noreferrer";return a;
}
function tarjeta(opciones){
  const p=opciones[0],card=crear("article");
  const sello=crear("div",p.clase);sello.className="sello";
  const foto=opciones.find(x=>x.imagen)?.imagen;
  if(foto){
    const img=crear("img");img.alt="";img.loading="lazy";img.onerror=()=>img.replaceWith(sello);
    img.src=foto;card.append(img);
  }else card.append(sello);
  card.append(crear("small",p.clase+" · "+fecha(p.observadoEn)),crear("h3",p.nombre),crear("strong",clp(p.precio)),link(p,p.tienda));
  const dosis=parseInt(el("medida").value);
  card.append(crear("p",p.ml?clp(p.precio*1000/p.ml)+" / L · "+clp(p.precio*dosis/p.ml)+" por "+dosis+" ml":
    p.clase==="Combos"?"Precio del conjunto":"Volumen por confirmar"));
  if(opciones.length>1){
    const d=crear("details");
    d.append(crear("summary","Ver "+opciones.length+" precios · Diferencia "+clp(opciones.at(-1).precio-p.precio)));
    for(const o of opciones)d.append(link(o,o.tienda+" · "+clp(o.precio)));
    card.append(d);
  }
  return card;
}
function mas(){
  const lote=grupos.slice(limite,limite+24);
  el("lista").append(...lote.map(tarjeta));
  limite+=lote.length;el("mas").hidden=limite>=grupos.length;
}
function mostrar(){
  const tienda=el("tienda").value,orden=el("orden").value;
  const terminos=normal(el("buscar").value).split(/\s+/);
  const mapa=new Map();
  for(const p of filas){
    if(tipo!=="Todo"&&tipo!==p.clase)continue;
    if(tienda&&p.tienda!==tienda)continue;
    if(!terminos.every(t=>p.busqueda.includes(t)))continue;
    const key=JSON.stringify([p.clase,p.observadoEn,p.ml,p.titulo,p.marca&&!p.titulo.includes(normal(p.marca))?normal(p.marca):"",p.ml?null:p.url]);
    const opciones=mapa.get(key)??[];
    if(!opciones.some(o=>o.tienda===p.tienda&&o.precio===p.precio))opciones.push(p);
    mapa.set(key,opciones);
  }
  const valor=p=>orden==="precio"?p.precio:p.ml?p.precio/p.ml:Infinity;
  grupos=[...mapa.values()].map(a=>a.sort((x,y)=>x.precio-y.precio))
    .sort(([a],[b])=>valor(a)-valor(b)||b.observadoEn.localeCompare(a.observadoEn)||a.precio-b.precio);
  for(const b of el("tipos").children)b.setAttribute("aria-pressed",String(b.textContent===tipo));
  el("estado").textContent=grupos.length?grupos.length.toLocaleString("es-CL")+" resultados":"Sin resultados";
  if(!grupos.length&&tienda==="El Surfista"&&tipo!=="Combos")el("estado").textContent="Sin coincidencias. Prueba en Combos.";
  el("nota").textContent=(tienda.startsWith("Líquidos")?"Retiro en Rengo 769, Concepción. ":"")+
    (tipo==="Combos"?"Precio del conjunto sin calcular medidas. ":"Compara la fecha de cada precio. ")+
    "Precios web sin despacho. Confirma stock y precio en tienda.";
  el("lista").replaceChildren();limite=0;mas();
}
async function iniciar(){
  const r=await consultarCanasta("/api/bar");
  if(!r.ok)throw Error();
  for(const p of await r.json()){
    const clase=categoriaBar(p.nombre,p.tipo);
    if(!clase||!p.url.startsWith("https://"))continue;
    const ml=clase==="Combos"?null:volumenBar(p.nombre);
    const titulo=normal(p.nombre).replace(/(\d+)\s*(?:ml|cc)\b/g,"$1ml").replace(/º/g,"°").replace(/\bbotella\b/g,"").replace(/\s+/g," ").trim();
    filas.push({...p,ml,titulo,clase,busqueda:normal([p.nombre,p.marca,clase].join(" "))});
  }
  for(const t of [...new Set(filas.map(p=>p.tienda))].sort())el("tienda").add(new Option(t,t));
  for(const t of tipos){
    if(t!=="Todo"&&!filas.some(p=>p.clase===t))continue;
    const b=crear("button",t);
    b.onclick=()=>{tipo=t;mostrar()};
    el("tipos").append(b);
  }
  el("buscar").value=(q.get("buscar")||"").slice(0,100);
  el("buscar").oninput=mostrar;
  for(const id of ["medida","orden","tienda"])el(id).onchange=mostrar;
  el("reset").onclick=()=>{
    for(const id of ["buscar","tienda"])el(id).value="";
    el("orden").value="litro";el("medida").value="45 ml";tipo="Todo";mostrar();
  };
  el("mas").onclick=mas;
  mostrar();
}
iniciar().catch(()=>{el("estado").textContent="No se pudo abrir Mi Bar. Revisa la conexión o la copia guardada."});

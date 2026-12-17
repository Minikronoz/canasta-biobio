(()=>{
const el=id=>document.getElementById(id);
const tiendas={jumbo:"Jumbo","santa-isabel":"Santa Isabel",unimarc:"Unimarc",acuenta:"aCuenta",alvi:"Alvi"};
const nodo=(tag,txt,clase)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(clase)n.className=clase;return n};
const normal=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const dinero=new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"});
const fecha=dia=>dia.split("-").reverse().join("/");
let grupos=[],activo,editable=false,local=false,ocupado=false,cargado=0;
const aviso=txt=>el("mensaje-revision").textContent=txt;
for(const [k,t] of Object.entries(tiendas))el("tienda-revision").add(new Option(t,k));
function vista(revisar){
  el("operaciones").hidden=revisar;el("revision").hidden=!revisar;
  el("revisar").setAttribute("aria-pressed",revisar);el("operacion").setAttribute("aria-pressed",!revisar);
  if(revisar&&Date.now()-cargado>180000)cargar(false);
}
el("revisar").onclick=()=>vista(true);el("operacion").onclick=()=>vista(false);
el("escanear").onclick=()=>cargar(true);
function esperar(valor){
  ocupado=valor;el("escanear").disabled=valor;
  for(const b of document.querySelectorAll("#criterios input,#criterios select,.bandeja button"))b.disabled=valor;
}
async function cargar(nueva){
  if(ocupado)return;esperar(true);aviso("Revisando el catálogo y las lecturas de cada tienda…");
  try{
    const r=await fetch("duplicados"+(nueva?"?actualizar=1":""));
    if(r.status===401&&movil)return bloquear();
    if(!r.ok)throw Error();
    const data=await r.json();grupos=data.grupos;local=data.local;editable=data.editable;cargado=Date.now();
    el("entorno").textContent=local?"Vista previa · Las decisiones se guardan en este PC. Recarga el catálogo local para verlas.":editable?"Guardado en Atlas · Las agrupaciones aprobadas se aplican al catálogo público. Puedes deshacerlas.":"Solo lectura · Guardado en Atlas pendiente de habilitación.";
    esperar(false);pintar();aviso("Se detectaron "+grupos.length+" grupos por nombre y marca. Confirma variedad, tamaño y envase.");
  }catch{esperar(false);aviso("No se pudo completar la lectura. Vuelve a analizar.");if(activo)detalle(activo)}
}
const estado=g=>g.revision?.estado??"pendiente";
function pintar(){
  const t=el("tienda-revision").value,e=el("estado-revision").value;
  const palabras=normal(el("texto-revision").value).trim().split(/\s+/);
  const filas=grupos.filter(g=>(!t||g.cadena===t)&&(!e||e===estado(g)||(!g.revision&&e===(g.bloqueo?"bloqueado":"revisable")))&&
    palabras.every(k=>normal(g.fichas.map(p=>[p.marca,p.nombre,p.url,p.id].join(" ")).join(" ")).includes(k)));
  activo=filas.find(g=>g.id===activo?.id)??filas[0];
  const cola=el("cola"),lista=nodo("div",null,"candidatos");
  cola.replaceChildren(nodo("h2",filas.length+" de "+grupos.length+" grupos"),lista);
  for(const g of filas){
    const b=nodo("button"),p=g.fichas[0];b.setAttribute("aria-pressed",g===activo);
    b.append(nodo("small",tiendas[g.cadena]+" · "+g.fichas.length+" fichas"),nodo("b",p.nombre),nodo("small",g.revision?estado(g):g.bloqueo?"Con diferencias":g.iguales+" de "+g.dias+" días coincidentes"));
    b.onclick=()=>{lista.querySelector('[aria-pressed=true]')?.setAttribute("aria-pressed",false);b.setAttribute("aria-pressed",true);activo=g;detalle(g);if(innerWidth<760)el("comparacion").scrollIntoView({block:"start"})};
    lista.append(b);
  }
  const elegido=lista.querySelector('[aria-pressed=true]');if(elegido)lista.scrollTop=elegido.offsetTop-30;
  detalle(activo);
}
function detalle(g){
  const box=el("comparacion");box.replaceChildren();
  if(!g){box.append(nodo("h2","No hay grupos para estos filtros"));return}
  box.append(nodo("p",tiendas[g.cadena]+"  /  "+g.fichas[0].marca,"cadena"),nodo("h2",g.fichas[0].nombre));
  const motivo=g.bloqueo||("Mismo nombre y marca · Precio y stock disponible coincidentes en "+g.iguales+" de "+g.dias+" días comunes.");
  box.append(nodo("p",motivo,g.bloqueo?"diferente":"coincide"));
  const fichas=nodo("div",null,"pareja");
  for(const p of g.fichas){
    const item=nodo("div"),l=p.lectura;
    if(p.imagen?.startsWith("https://")){
      const img=nodo("img");img.referrerPolicy="no-referrer";img.alt=p.nombre;img.src=p.imagen;img.onerror=()=>img.replaceWith(nodo("small","Sin imagen"));item.append(img);
    }
    item.append(nodo("small","Ficha · "+p.id.slice(-8)),nodo("b",p.nombre),nodo("strong",l?.estado==="disponible"&&l.precio?dinero.format(l.precio):"Sin precio disponible"),nodo("small",l?fecha(l.dia)+" · "+l.categoria:"Sin lectura reciente"));
    try{
      const u=new URL(p.url);
      if(u.protocol==="https:"&&u.hostname==="www."+g.cadena.replace("-","")+".cl"){
        const a=nodo("a","Ficha oficial ↗");a.href=p.url;a.target="_blank";a.rel="noreferrer noopener";
        item.append(nodo("small",decodeURIComponent(u.pathname).replace(/^\/(product\/)?/,"").replace(/\/p$/,""),"ruta"),a);
      }
    }catch{}
    fichas.append(item);
  }
  box.append(fichas);
  if(g.revision)box.append(nodo("p",(estado(g)==="aprobado"?"Agrupación aprobada":"Agrupación rechazada")+" · "+new Date(g.revision.fecha).toLocaleString("es-CL")));
  if(!editable)return;
  const botones=nodo("div",null,"decidir");
  if(!g.revision){
    const confirmar=nodo("input");confirmar.type="checkbox";
    const ok=nodo("button","Aprobar agrupación","aprobar");ok.disabled=true;
    if(!g.bloqueo){
      const label=nodo("label");label.append(confirmar," Verifiqué que coinciden variedad, formato y cantidad.");box.append(label);
      confirmar.onchange=()=>ok.disabled=!confirmar.checked;
      ok.onclick=()=>decidir(g,"aprobado");botones.append(ok);
    }
    const no=nodo("button","Rechazar");no.onclick=()=>decidir(g,"rechazado");botones.append(no);
  }else{
    const deshacer=nodo("button","Devolver a pendientes");deshacer.onclick=()=>decidir(g,"pendiente");botones.append(deshacer);
  }
  box.append(botones);
}
async function decidir(g,nuevo){
  if(ocupado)return;esperar(true);aviso("Guardando decisión…");
  try{
    const r=await fetch("duplicados",{method:"POST",headers:{"Content-Type":"application/json","X-Revision":"1"},body:JSON.stringify({id:g.id,version:g.version,estado:nuevo,anterior:g.revision?.fecha??null})});
    if(r.status===401&&movil)return bloquear();
    if(!r.ok)throw Error();
    g.revision=(await r.json()).revision;
    esperar(false);pintar();
    aviso(g.fichas[0].nombre+" · "+({aprobado:"Agrupación aprobada",rechazado:"Agrupación rechazada",pendiente:"De vuelta en pendientes"})[nuevo]);
  }catch{esperar(false);detalle(g);aviso("No se guardó la decisión. Vuelve a analizar antes de continuar.")}
}
for(const id of ["tienda-revision","estado-revision","texto-revision"])el(id).oninput=pintar;
})();
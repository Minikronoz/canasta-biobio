// Reutilizar el optimizador de la lista: no sumar descuentos de tiendas incompatibles.
function proponerMarcas(lineas,canales,limite,base,opciones,dia){
  const cambios=[];
  const ampliadas=lineas.map((l,j)=>{
    const actual=base.tiendas.find(t=>t.productos.some(p=>p.id===l.id));
    const origen=actual && l.ofertas[actual.i];
    const alternativas=opciones.get(l.id)??[];
    const costos=[...l.costos], porTienda=[];
    if(origen?.observadoEn===dia && !origen.muestra){
      for(const grupo of alternativas){
        // No usar ofertas antiguas para calcular la rebaja de la nueva marca.
        if(grupo.some(p=>disponible(p)&&p.observadoEn!==dia))continue;
        grupo.forEach((p,i)=>{
          if(!disponible(p)||p.muestra||p.precio<=0||p.precio>=origen.precio)return;
          const costo=p.precio*l.cantidad;
          if(costo<(costos[i]??Infinity)){
            costos[i]=costo;
            porTienda[i]={grupo,p,origen,j,antes:actual.tienda};
          }
        });
      }
    }
    return {...l,costos,porTienda};
  });
  const plan=planificarCompra(ampliadas,canales,limite).mejor;
  if(!plan || plan.total>=base.total)return cambios;
  for(const compra of plan.tiendas){
    for(const producto of compra.productos){
      const cambio=ampliadas.find(l=>l.id===producto.id).porTienda[compra.i];
      if(cambio)cambios.push({...cambio,tienda:compra.tienda});
    }
  }
  return cambios;
}

function simularMarcas(lineas,canales,limite,cambios){
  const nuevas=lineas.map((l,j)=>{
    const cambio=cambios.find(c=>c.j===j);
    if(!cambio)return l;
    const {grupo,p}=cambio;
    return {...l,id:p.id,nombre:p.nombre,ofertas:grupo,costos:grupo.map(o=>disponible(o)&&o.precio>0?o.precio*l.cantidad:null)};
  });
  const plan=planificarCompra(nuevas,canales,limite).mejor;
  return {nuevas,plan};
}

let turnoMarcas=0, deshacerMarcas=null;
function limpiarAlternativas(){
  turnoMarcas++;
  el("alternativas").hidden=true;
  el("alternativas").replaceChildren();
  el("deshacer-marcas").hidden=!deshacerMarcas || deshacerMarcas.lista!==listaActiva ||
    deshacerMarcas.firma!==firmaLista(lineasCanasta,listaActiva.limite);
}

async function sugerirMarcas(lineas,canales,limite,base){
  const panel=el("alternativas");
  if(!el("canasta").open||!lineas.length)return;
  const turno=turnoMarcas;
  panel.hidden=false;
  const estado=nodo("small",base?"Buscando alternativas de otras marcas…":"Para estimar ahorros necesitamos precios para toda la lista.");
  panel.replaceChildren(estado);
  if(!base)return;
  await new Promise(resolve=>setTimeout(resolve,180));
  if(turno!==turnoMarcas||!el("canasta").open)return;
  const opciones=new Map();
  let dia;
  try{
    for(let i=0;i<lineas.length;i+=100){
      const ids=lineas.slice(i,i+100).map(l=>l.id).join(",");
      const datos=await pedir(new URLSearchParams({modo:"alternativas",ids}));
      if(turno!==turnoMarcas || !el("canasta").open)return;
      if(dia && dia!==datos.dia)throw Error();
      dia=datos.dia;
      for(const fila of datos.filas)opciones.set(fila.id,fila.opciones);
    }
  }catch{
    if(turno!==turnoMarcas)return;
    estado.textContent="No se pudieron consultar alternativas. ";
    const reintentar=nodo("button","Reintentar");
    reintentar.onclick=dibujarCanasta;
    estado.append(reintentar);return;
  }
  const cambios=proponerMarcas(lineas,canales,limite,base,opciones,dia);
  if(!cambios.length){
    estado.textContent="Sin alternativas más económicas verificadas hoy para el mismo formato.";
    return;
  }
  const detalle=nodo("details"),cabecera=nodo("summary"),ahorro=nodo("strong"),texto=nodo("span");
  cabecera.append(ahorro,texto);
  detalle.append(cabecera,nodo("small","Mismo formato y descripción comparable. Revisa ingredientes y alérgenos en la ficha de cada marca."));
  const importes=[];
  const checks=cambios.map(({p,origen,j,antes,tienda})=>{
    const fila=nodo("div"),etiqueta=nodo("label"),check=nodo("input"),foto=nodo("img"),contenido=nodo("div");
    fila.className="opcion-marca";
    check.type="checkbox";check.checked=true;
    check.setAttribute("aria-label","Cambiar "+lineas[j].nombre+" por "+p.nombre);
    foto.alt="";if(p.imagen)foto.src=p.imagen;
    const n=lineas[j].cantidad;
    const referencia=nodo("small",n+" × "+lineas[j].nombre+" · "+antes+" · "+moneda.format(origen.precio*n));
    const nuevo=nodo("b",n+" × "+p.nombre);
    const valor=nodo("span",tienda+" · "+moneda.format(p.precio*n));
    importes.push({valor,enlace:nodo("a","Ver ficha ↗")});
    const enlace=importes.at(-1).enlace;
    enlace.href=p.url;enlace.target="_blank";enlace.rel="noopener";
    contenido.append(referencia,nuevo,valor);
    etiqueta.append(check,foto,contenido);
    fila.append(etiqueta,enlace);detalle.append(fila);
    return check;
  });
  const total=nodo("p"),aplicar=nodo("button","Aplicar cambios");
  total.setAttribute("role","status");
  aplicar.id="aplicar-marcas";
  detalle.append(total,aplicar);
  function actualizar(){
    const elegidos=cambios.filter((_,i)=>checks[i].checked);
    const {plan,nuevas}=simularMarcas(lineas,canales,limite,elegidos);
    const diferencia=plan?base.total-plan.total:0;
    cambios.forEach(({p,grupo,j,origen,tienda},i)=>{
      const compra=checks[i].checked && plan?.tiendas.find(t=>t.productos.some(o=>o.id===p.id));
      const oferta=compra?grupo[compra.i]:p;
      const n=lineas[j].cantidad;
      const ahorroLinea=(origen.precio-oferta.precio)*n;
      importes[i].valor.textContent=(compra?compra.tienda:tienda)+" · "+moneda.format(oferta.precio*n)
        +(ahorroLinea>0 && checks[i].checked && compra?" · Ahorras "+moneda.format(ahorroLinea):"");
      importes[i].enlace.href=oferta.url;
    });
    aplicar.disabled=diferencia<=0;
    ahorro.textContent=diferencia>0?"Ahorra "+moneda.format(diferencia)+" cambiando de marca":"Revisa las alternativas";
    texto.textContent=cambios.length===1?"1 cambio disponible":cambios.length+" cambios disponibles";
    total.textContent=plan?"Lista estimada · "+moneda.format(base.total)+" → "+moneda.format(plan.total):"La selección supera el límite de tiendas.";
    if(plan&&diferencia<=0&&elegidos.length)total.textContent+=" · Sin ahorro con esta combinación.";
    aplicar.textContent=elegidos.length===1?"Aplicar 1 cambio":"Aplicar "+elegidos.length+" cambios";
    aplicar.onclick=()=>{
      if(turno!==turnoMarcas||diferencia<=0)return;
      const anteriores=lineasCanasta.map(l=>({...l}));
      for(const c of elegidos)registrar(c.grupo);
      const agrupadas=new Map();
      for(const {id,nombre,cantidad} of nuevas){
        const clave=ofertasPorId.get(id)??id;
        const linea=agrupadas.get(clave)??{id,nombre,cantidad:0};
        linea.cantidad+=cantidad;
        agrupadas.set(clave,linea);
      }
      lineasCanasta=[...agrupadas.values()];
      deshacerMarcas={lista:listaActiva,firma:firmaLista(lineasCanasta,listaActiva.limite),anteriores};
      el("lineas-canasta").replaceChildren();
      guardarCanasta("Ahorro estimado de "+moneda.format(diferencia)+" en "+listaActiva.nombre+".");
      el("deshacer-marcas").focus();
    };
  }
  checks.forEach(c=>c.onchange=actualizar);
  actualizar();
  panel.replaceChildren(detalle);
}

function restaurarMarcas(){
  if(!deshacerMarcas||deshacerMarcas.lista!==listaActiva||deshacerMarcas.firma!==firmaLista(lineasCanasta,listaActiva.limite))return;
  lineasCanasta=deshacerMarcas.anteriores;
  deshacerMarcas=null;
  el("lineas-canasta").replaceChildren();
  guardarCanasta("Se restauraron los productos anteriores.");
}

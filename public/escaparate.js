// Componentes del catálogo. Se reutilizan el formulario original y el plan de compra.
const escaparate=(()=>{
  const accesos={
    despensa:"Aceite|Arroz|Fideos|Azúcar|Harina|Café|Atún|Salsa|Lentejas",
    snacks:"Chocolate|Galletas|Papas|Maní|Gomitas",bebe:"Pañales|Toallitas|Papilla|Shampoo",
    frutas:"Manzana|Plátano|Tomate|Papa|Palta",panaderia:"Pan|Torta|Queque|Molde",
    higiene:"Shampoo|Jabón|Desodorante|Dental",mascotas:"Perro|Gato|Arena|Snack",
    hogar:"Vaso|Plato|Bolsa|Botella",botilleria:"Vino|Pisco|Ron|Whisky|Gin",
    huevos:"Huevos|Mantequilla|Margarina",postres:"Flan|Gelatina|Manjar|Chocolate",
    preparados:"Pollo|Ensalada|Pizza",vegetales:"Almendra|Avena|Soya",refrigerados:"Jamón|Queso|Salchicha"
  };
  const dibujos={
    Aceite:"M10 3h4v4l3 4v10H7V11l3-4zM7 13h10M7 18h10",
    Arroz:"M3 12h18q-1 8-9 8t-9-8M5 12a7 6 0 0 1 14 0M9 8l1 1m3-2 1 1",
    Fideos:"M5 11h14l-2 10H7zM8 11 6 3m5 8L10 2m3 9 1-9m2 9 2-8",
    Café:"M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h2a3 3 0 0 1 0 6h-2M8 6V3m5 3V3",
    Atún:"M3 9a9 4 0 1 0 18 0 9 4 0 1 0-18 0M3 9v6a9 4 0 0 0 18 0V9M9 9h5",
    Azúcar:"M4 9l8-5 8 5v8l-8 5-8-5zM4 9l8 5 8-5M12 14v8",
    Harina:"M6 3h12l-2 4 3 5v9H5v-9l3-5zM8 7h8m-4 5v6m-3-5 3 2 3-2"
  };
  let caja,barra,atajos,mas,origenPanel,grupo,complemento,ultimaCategoria;
  const estrecho=matchMedia("(max-width: 959px)");
  function colocar(){
    const cuarta=el("lista").querySelectorAll("article")[3];
    if(estrecho.matches&&cuarta)cuarta.after(barra);
    else el("filtros").after(barra);
  }
  function iniciar(){
    estrecho.addEventListener("change",colocar);
    caja=el("opciones");
    origenPanel=document.createComment("Filtros móviles");
    caja.before(origenPanel);
    const lado=el("lateral");
    const titular=lado.querySelector("h2"),boton=nodo("button","Categorías");
    boton.type="button";boton.setAttribute("aria-controls","categorias");
    boton.setAttribute("aria-expanded","true");titular.replaceChildren(boton);
    boton.onclick=()=>{
      const visible=boton.getAttribute("aria-expanded")==="true";
      boton.setAttribute("aria-expanded",String(!visible));
      lado.classList.toggle("plegado",visible);
    };
    const rango=nodo("label","Tope de precio");
    rango.className="limite-precio";
    const slider=nodo("input");slider.type="range";slider.min=0;slider.max=100;slider.value=100;
    const valor=nodo("span");
    rango.append(valor,slider);caja.querySelector(".rango").after(rango);
    const techo=el("hastaPrecio");
    function indicar(){
      valor.textContent=techo.value?moneda.format(techo.value):"Sin límite";
      slider.setAttribute("aria-valuetext",valor.textContent);
    }
    slider.oninput=e=>{
      e.stopPropagation();
      techo.value=slider.value==100?"":Math.max(1,Number(slider.value)**2*10);
      indicar();
      clearTimeout(timer);turno++;pagina=1;timer=setTimeout(mostrar,220);
    };
    caja.addEventListener("input",e=>{if(e.target===techo)sincronizar()});
    function sincronizar(){
      slider.value=techo.value?Math.min(99,Math.round(Math.sqrt(techo.value/10))):100;
      indicar();
    }
    caja.sincronizar=sincronizar;
    caja.addEventListener("input",e=>{
      if(caja.parentElement===lado&&!e.cancelBubble)el("filtros").oninput(e);
    });
    caja.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input"))e.preventDefault()});
    atajos=nodo("div");atajos.setAttribute("role","group");atajos.id="subcategorias";atajos.hidden=true;
    atajos.setAttribute("aria-label","Búsquedas rápidas de la categoría");
    el("filtros").before(atajos);
    barra=nodo("section");barra.id="seleccion";barra.hidden=true;
    el("filtros").after(barra);
    mas=nodo("button","Cargar más productos");mas.id="ampliar";mas.hidden=true;
    el("lista").after(mas);
    mas.onclick=()=>{if(mas.disabled)return;mas.disabled=true;pagina++;mostrar(true)};
    const resumen=nodo("aside");resumen.id="resumen-fijo";resumen.hidden=true;
    resumen.setAttribute("aria-label","Resumen de mi lista");el("contenido").append(resumen);
    const movil=nodo("button");movil.id="resumen-movil";movil.hidden=true;
    movil.onclick=()=>el("abrir-canasta").click();document.body.append(movil);
    for(const id of ["rebajas","ahorros"]){
      const bloque=el(id),pista=bloque.querySelector("div");
      navegacion(bloque,pista);
    }
    navegacion(el("oportunidades"),el("minimos"));
    el("presupuesto").addEventListener("input",()=>queueMicrotask(dibujarTotales));
  }
  function adaptar(lateral){
    const lado=el("lateral");
    if(lateral!==(caja.parentElement===lado)){
      caja.close();
      if(lateral){lado.append(caja);caja.open=true}
      else origenPanel.after(caja);
    }
    if(lateral){
      caja.querySelectorAll("input,select").forEach(c=>c.setAttribute("form","filtros"));
    }
    caja.sincronizar();
    const inicio=document.body.classList.contains("es-portada");
    const clave=esBebidas?"bebidas":categoria;
    const activo=!inicio&&!soloFav;
    if(!activo||!categoria||campo.value||!el("activos").hidden)barra.hidden=true;
    atajos.hidden=!activo||!accesos[clave];
    if(!atajos.hidden){
      if(ultimaCategoria!==clave){
        ultimaCategoria=clave;
        atajos.replaceChildren(...accesos[clave].split("|").map(t=>{
          const b=nodo("button",t),svg=iconoCategoria(clave);
          if(dibujos[t])svg.querySelector("path")?.setAttribute("d",dibujos[t]);
          b.prepend(svg);b.type="button";
          b.onclick=()=>{
            campo.value=campo.value===t?"":t;permitirLista=false;cerrarLista();
            marcasElegidas.clear();el("marca").value=el("formato").value="";
            pagina=1;clearTimeout(timer);mostrar();
          };
          return b;
        }));
      }
      for(const b of atajos.children)b.setAttribute("aria-pressed",String(campo.value===b.textContent));
    }
    if(inicio){mas.hidden=true;barra.hidden=true;grupo?.abort()}
  }
  function navegacion(bloque,pista){
    pista.classList.add("pista");pista.tabIndex=0;
    pista.setAttribute("aria-label",bloque.querySelector("h2").textContent);
    const nav=nodo("span");nav.className="pasos";
    const botones=[-1,1].map(d=>{
      const b=nodo("button",d<0?"‹":"›");b.type="button";
      b.setAttribute("aria-label",(d<0?"Anteriores":"Siguientes")+" · "+bloque.querySelector("h2").textContent);
      b.onclick=()=>pista.scrollBy({left:d*pista.clientWidth*.85,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
      nav.append(b);return b;
    });
    bloque.querySelector("h2").after(nav);
    function ajustar(){
      botones[0].disabled=pista.scrollLeft<1;
      botones[1].disabled=pista.scrollLeft+pista.clientWidth>=pista.scrollWidth-1;
      nav.hidden=botones.every(b=>b.disabled);
    }
    pista.addEventListener("scroll",ajustar,{passive:true});
    new ResizeObserver(ajustar).observe(pista);
    new MutationObserver(ajustar).observe(pista,{childList:true});
  }
  async function obtener(tipo,cat,signal){
    const q=new URLSearchParams({tipo,categoria:cat,pagina:"1"});
    const r=await consultarCanasta("/api/destacados?"+q,{signal,priority:"low"});
    if(!r.ok)throw Error();
    return (await r.json()).items.slice(0,10);
  }
  function portada(){
    complemento?.disconnect();
    complemento=new IntersectionObserver(entradas=>{
      for(const e of entradas)if(e.isIntersecting){
        const bloque=e.target,pista=bloque.querySelector(".pista");
        complemento.unobserve(bloque);
        const primero=pista.firstChild;
        obtener(bloque.querySelector(".ver-mas").dataset.tipo,"").then(items=>{
          if(primero===pista.firstChild&&items.length>pista.children.length)
            pista.append(...items.slice(pista.children.length).map(filaExtra));
        }).catch(()=>{});
      }
    },{rootMargin:"240px"});
    complemento.observe(el("rebajas"));complemento.observe(el("ahorros"));
  }
  function catalogo(d,actual,ampliar){
    mas.hidden=pagina>=d.paginas||!d.filas.length;mas.disabled=false;
    if(ampliar)return;
    grupo?.abort();
    colocar();
    if(!categoria||soloFav||campo.value||!el("activos").hidden||pagina>1){
      barra.hidden=true;return;
    }
    if(barra.dataset.cat===categoria&&barra.childElementCount){barra.hidden=false;return}
    const c=categoria;
    barra.hidden=true;grupo=new AbortController();
    obtener("ahorros",c,grupo.signal).then(items=>{
      if(actual!==turno||!items.length)return;
      const titulo=nodo("h2","Mayores ahorros en "+(categorias[esBebidas?"bebidas":c]??c));
      const ver=nodo("button","Ver más →");ver.type="button";ver.className="todo-ahorro";
      ver.onclick=()=>{
        explorar.dataset.tipo="ahorros";categoriaExtra.value=c;tiendaExtra.value="";
        el("titulo-explorar").textContent=titulo.textContent;
        el("criterio").textContent="Diferencias entre cadenas para el mismo producto y día.";
        explorar.showModal();cargarDestacados(true);
      };
      const pista=nodo("div");
      pista.append(...items.map(filaExtra));barra.replaceChildren(titulo,ver,pista);
      barra.dataset.cat=c;barra.hidden=false;navegacion(barra,pista);
    }).catch(()=>{});
  }
  function resumir(plan,individual,deAyer=0){
    const aside=el("resumen-fijo"),movil=el("resumen-movil");
    const n=totalUnidades();aside.hidden=movil.hidden=!n;
    if(!n){aside.replaceChildren();return}
    const ayer=deAyer>0&&deAyer===lineasCanasta.length;
    const parcial=plan&&deAyer&&!ayer?textoAyer(deAyer):"";
    const monto=plan?moneda.format(plan.total):"Faltan precios";
    const boton=nodo("button","Comparar mi lista →");
    boton.onclick=()=>el("abrir-canasta").click();
    const nombre=nodo("h2",listaActiva.nombre);
    const total=nodo("strong",monto);
    const limite=leerPresupuesto(el("presupuesto").value);
    const texto=n+" "+(n===1?"unidad":"unidades");
    const unidades=nodo("small",texto);
    movil.replaceChildren(nodo("span",parcial?"Mi lista · "+parcial:"Mi lista · "+texto),nodo("b",monto+(ayer?" ayer":"")+" →"));
    const items=nodo("div");items.className="mini-lineas";
    for(const l of lineasCanasta){
      const fila=nodo("div"),imagen=nodo("img"),p=ofertasPorId.get(l.id)?.find(p=>p?.imagen);
      if(p){imagen.src=p.imagen;imagen.alt="";imagen.loading="lazy";fila.append(imagen)}
      fila.append(nodo("span",l.nombre),controlCantidad(l));
      items.append(fila);
    }
    const anterior=aside.querySelector(".mini-lineas");
    const posicion=anterior?.scrollTop??0;
    const foco=[...aside.querySelectorAll(".control-cantidad button")].indexOf(document.activeElement);
    aside.replaceChildren(nombre,unidades,items,nodo("small",window.copiaLocal?"Estimación · copia del "+window.copiaLocal:ayer?"Estimación de ayer":"Estimación de hoy"+(parcial?" · "+parcial:"")),total);
    if(plan){
      aside.append(nodo("p",plan.tiendas.map(t=>t.tienda).join(" + ")));
      if(individual?.total>plan.total)aside.append(nodo("b","Ahorras "+moneda.format(individual.total-plan.total)+" al combinar"));
      if(limite)aside.append(nodo("p",(limite<plan.total?"Exceso de ":"Saldo de ")+moneda.format(Math.abs(limite-plan.total))));
    }
    aside.append(boton);items.scrollTop=posicion;
    if(foco>=0)([...items.querySelectorAll("button")][foco]??boton).focus({preventScroll:true});
  }
  return {iniciar,adaptar,portada,catalogo,resumir};
})();

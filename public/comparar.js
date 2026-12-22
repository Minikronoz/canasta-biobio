const el = id => document.getElementById(id);
const ruta=location.pathname.toLowerCase().replace(/\/$/,"");
const esBebidas=ruta==="/bebidas";
const venta=["Venta",{granel:"A granel",envasado:"Envasado"}];
const lactosa=["Lactosa",{sin:"Sin lactosa"}];
const seccionesFrescas={
  carnes:{
    filtros:{
      tipo:["Animal",{vacuno:"Vacuno",pollo:"Pollo",cerdo:"Cerdo",pavo:"Pavo",cordero:"Cordero",pescado:"Pescados",mariscos:"Mariscos",otros:"Otros o sin indicar"}],
      corte:["Corte",{pechuga:"Pechuga",trutro:"Trutro",costillar:"Costillar",lomo:"Lomo",posta:"Posta",molida:"Molida",filete:"Filete",bistec:"Bistec",chuleta:"Chuleta",plateada:"Plateada",pulpa:"Pulpa",entrana:"Entraña",asado:"Asado"}],
      conservacion:["Conservación",{congelado:"Congelado",refrigerado:"Refrigerado",fresco:"Fresco"}],
      venta:["Presentación",{...venta[1],vacio:"Al vacío"}]
    },
    accesos:[["Pollo","tipo","pollo"],["Vacuno","tipo","vacuno"],["Cerdo","tipo","cerdo"],["Pescados","tipo","pescado"]],
    texto:"Compara cortes por kilo. Los productos sin peso exacto se muestran solo con su precio de venta."
  },
  limpieza:{
    filtros:{
      tipo:["Producto",{detergente:"Detergentes",loza:"Lavalozas",suavizante:"Suavizantes",quitamanchas:"Quitamanchas",cloro:"Cloro",desinfectante:"Desinfectantes",limpiador:"Limpiadores",papel:"Papeles y servilletas",bolsas:"Bolsas de basura",accesorios:"Accesorios",aroma:"Aromatizantes",otros:"Otros"}],
      presentacion:["Presentación",{liquido:"Líquido",polvo:"Polvo",gel:"Gel",aerosol:"Aerosol",capsula:"Cápsulas",pastilla:"Pastillas"}],
      concentracion:["Concentración",{concentrado:"Solo concentrados"}],
      recarga:["Envase",{si:"Recargas y repuestos"}]
    },
    accesos:[["Detergentes","tipo","detergente"],["Cloro","tipo","cloro"],["Lavalozas","tipo","loza"],["Recargas","recarga","si"]],
    texto:"Compara por litro, kilo o unidad. El precio por litro no tiene en cuenta la dosis por lavado."
  },
  congelados:{
    filtros:{
      tipo:["Tipo",{helados:"Helados",verduras:"Verduras y legumbres",frutas:"Frutas",papas:"Papas",hamburguesas:"Hamburguesas",nuggets:"Nuggets",mar:"Pescados y mariscos",postres:"Postres",hielo:"Hielo",otros:"Otros"}],
      preparacion:["Preparación",{prefrito:"Prefrito",apanado:"Apanado",precocido:"Precocido"}],
      presentacion:["Presentación",{pack:"Pack o varias unidades",bolsa:"Bolsa",pote:"Pote"}]
    },
    accesos:[["Verduras","tipo","verduras"],["Papas","tipo","papas"],["Helados","tipo","helados"],["Frutas","tipo","frutas"]],
    texto:"Compara por kilo o litro según el envase. En los packs con porciones indicadas se suma el contenido."
  },
  lacteos:{
    filtros:{
      tipo:["Tipo",{leche:"Leche",polvo:"Leche en polvo",yogur:"Yogur y kéfir",crema:"Crema",mantequilla:"Mantequilla y margarina",postre:"Postres",otros:"Otros"}],
      grasa:["Contenido graso",{entera:"Entera",semi:"Semidescremada",descremada:"Descremada"}],lactosa
    },
    accesos:[["Leche","tipo","leche"],["Yogur y kéfir","tipo","yogur"],["Sin lactosa","lactosa","sin"]],
    texto:"Compara por litro o por kilo según el envase. En los packs usamos el contenido total indicado."
  },
  quesos:{
    filtros:{
      tipo:["Variedad",{gauda:"Gauda y Gouda",mantecoso:"Mantecoso",chanco:"Chanco",mozzarella:"Mozzarella",cheddar:"Cheddar",parmesano:"Parmesano",fresco:"Fresco, quesillo y ricotta",crema:"Queso crema",cabra:"Cabra",brie:"Brie",otros:"Otros"}],
      corte:["Presentación",{laminado:"Laminado",rallado:"Rallado o en hebras",trozo:"Trozo o barra"}],venta,lactosa
    },
    accesos:[["Gauda","tipo","gauda"],["Mantecoso","tipo","mantecoso"],["Laminado","corte","laminado"]],
    texto:"Compara variedades y cortes por kilo. Para el cálculo usamos el peso indicado en cada producto."
  },
  cecinas:{
    filtros:{
      tipo:["Tipo",{jamon:"Jamón y prosciutto",pechuga:"Pechuga",salame:"Salame",salchicha:"Salchichas y vienesas",longaniza:"Longanizas y chorizos",pate:"Paté",mortadela:"Mortadela",tocino:"Tocino",otros:"Otros"}],
      carne:["Carne indicada",{pavo:"Pavo",pollo:"Pollo",cerdo:"Cerdo",vacuno:"Vacuno"}],
      preparacion:["Preparación",{ahumado:"Ahumado",cocido:"Cocido",asado:"Asado"}],venta
    },
    accesos:[["Jamón","tipo","jamon"],["Pavo","carne","pavo"],["Salchichas","tipo","salchicha"]],
    texto:"Compara por kilo según el peso del paquete. Filtra por carne y preparación cuando figuren en el nombre."
  }
};
const claveSeccion=ruta.slice(1);
const fresca=Object.hasOwn(seccionesFrescas,claveSeccion)?seccionesFrescas[claveSeccion]:null;
const enSeccion=!!fresca || esBebidas || ruta==="/cervezas";
const filtrosSeccion=fresca?[...Object.keys(fresca.filtros),"rebaja"]:
  enSeccion?[...(esBebidas?["tipo","azucar","gas","retorno"]:["estilo","alcohol"]),"envase","pack","rebaja"]:[];
let origenes=[], tiendas=[], pagina=1;
const moneda = new Intl.NumberFormat("es-CL", {style:"currency", currency:"CLP"});
const fecha = new Intl.DateTimeFormat("es-CL", {dateStyle:"medium",timeZone:"UTC"});

const publicadoConPrecio = p => (p?.disponibilidad === "disponible" || p?.disponibilidad === "publicado") && Number.isFinite(p.precio);
const disponible=p=>publicadoConPrecio(p)&&(p.antiguedad??0)===0;
function preciosComparables(presentes){
  const actuales=presentes.filter(o=>disponible(o.p));
  return (actuales.length?actuales:presentes.filter(o=>o.p.antiguedad===1&&publicadoConPrecio(o.p)))
    .sort((a,b)=>a.p.precio-b.p.precio);
}
function vigencia(p){
  if(window.copiaLocal)return fechaBreve(p.observadoEn);
  const n=p.antiguedad;
  if(n===0)return "Hoy";
  if(n===1)return "Ayer";
  return n>1?"Hace "+n+" días":fechaBreve(p.observadoEn);
}
function etiquetaFormato(clave) {
  const [unidad, valor, ml] = clave.split(":");
  if(unidad==="envase")return (valor==="1"?"Individual":valor+" ×")+" "+ml+" ml";
  const mayor = unidad !== "un" && Number(valor) >= 1000;
  const cantidad = Number(valor) / (mayor ? 1000 : 1);
  const etiqueta = mayor ? (unidad === "ml" ? "L" : "kg") : unidad === "un" ? (cantidad === 1 ? "unidad" : "unidades") : unidad;
  return cantidad.toLocaleString("es-CL") + " " + etiqueta;
}

function nodo(tag, contenido) {
  const n=document.createElement(tag);
  if(contenido!=null) n.textContent=contenido;
  return n;
}
function botonFavorito(producto,completas){
  const clave=completas.find(Boolean).id;
  const marcado=()=>completas.flatMap(p=>p?[p,...p.variantes??[]]:[]).find(p=>favoritos.has(p.id));
  const fav=nodo("button");
  fav.type="button";
  fav.className="corazon";
  fav.dataset.grupo=clave;
  fav.setAttribute("aria-label","Favorito: "+producto.nombre);
  function pintar(boton){
    const activo=!!marcado();
    boton.textContent=activo?"♥":"♡";
    boton.setAttribute("aria-pressed",String(activo));
  }
  pintar(fav);
  fav.onclick=()=>{
    const anterior=marcado();
    if(anterior){for(const p of completas)if(p){favoritos.delete(p.id);for(const v of p.variantes??[])favoritos.delete(v.id)}}
    else if(favoritos.size<100)favoritos.set(clave,minimo(completas));
    else{
      const aviso="Puedes guardar hasta 100 favoritos.";
      if(explorar.open)avisarExtra(aviso);
      else el("aviso").textContent=aviso;
      return;
    }
    guardarFavoritos();
    if(soloFav){mostrar();return}
    for(const boton of document.querySelectorAll(".corazon")){
      if(boton.dataset.grupo===clave)pintar(boton);
    }
    alertas();
    if(explorar.open)avisarExtra(anterior?"Se quitó de favoritos.":"Guardado en favoritos.");
  };
  return fav;
}

const estadosPrecio={minimo:"Mínimo histórico",bajo:"Bajo el promedio",habitual:"Precio habitual",alto:"Precio alto"};
function indicadorPrecio(p,detalle=false){
  const d=p.detector;
  if(!d || !disponible(p))return null;
  if(d.estado==="antiguo" || d.estado==="insuficiente"){
    if(!detalle)return null;
    return nodo("small",d.estado==="antiguo"?"Última lectura hace más de dos días.":"Faltan datos para comparar con dos días previos.");
  }
  if(!detalle && d.estado==="habitual" && !el("detector").value && el("orden").value!=="descuento")return null;
  const bloque=nodo("div");
  bloque.className="indicador-precio "+d.estado;
  const porcentaje=Math.abs(d.variacion).toLocaleString("es-CL",{maximumFractionDigits:1})+" %";
  const etiqueta=nodo("span",estadosPrecio[d.estado]);
  const cambio=d.variacion===0?"Sin variación":(d.variacion<0?"−":"+")+porcentaje;
  bloque.append(etiqueta,nodo("span",cambio+" vs. promedio"));
  if(detalle){
    bloque.append(nodo("span","Promedio "+moneda.format(d.promedio)+" · "+d.dias+" días con precio en los 30 anteriores"));
    bloque.append(nodo("span","Mínimo registrado "+moneda.format(d.minimo)));
  }else{
    bloque.append(nodo("span",fechaBreve(p.observadoEn)+" · Prom. "+moneda.format(d.promedio)));
  }
  return bloque;
}

function tarjeta({visibles,diferencia,completas},seleccionadas) {
  const ofertas=completas.map((p,i)=>visibles[i]?p:null);
  const producto=ofertas.find(Boolean);
  const ficha=nodo("article"), foto=nodo("div"), datos=nodo("div");
  ficha.className="producto-web";
  foto.className="foto"; datos.className="datos";
  if(producto.imagen){const img=nodo("img"); img.onerror=()=>img.replaceWith(nodo("small","Sin imagen")); img.src=producto.imagen; img.alt=""; img.loading="lazy"; foto.append(img);}
  datos.append(nodo("small",producto.marca || tiendas[ofertas.findIndex(p=>p?.id===producto.id)]),nodo("h2",producto.nombre));
  const presentes = ofertas.map((p,i)=>({p,i})).filter(o=>o.p);
  const comprables=preciosComparables(presentes);
  const empatadas=comprables.filter(o=>o.p.precio===comprables[0].p.precio);
  const mejor=empatadas.sort((a,b)=>(a.p.detector?.variacion??Infinity)-(b.p.detector?.variacion??Infinity))[0];
  const indicador=mejor && indicadorPrecio(mejor.p);
  const anterior=presentes.filter(o=>publicadoConPrecio(o.p)&&o.p.antiguedad>0)
    .sort((a,b)=>a.p.antiguedad-b.p.antiguedad)[0];
  datos.append(nodo("b",mejor ? moneda.format(mejor.p.precio) : anterior?"Último registro":presentes.every(o=>o.p.disponibilidad==="agotado")?"Agotado":"Sin precio"));
  if(!mejor&&anterior){
    const nota=nodo("small",vigencia(anterior.p)+" · "+moneda.format(anterior.p.precio)+" en "+tiendas[anterior.i]);
    nota.className="precio-anterior";
    datos.append(nota);
  }
  if(mejor){
    const lugar=empatadas.length>1 && empatadas.every(o=>o.p.observadoEn===mejor.p.observadoEn)?empatadas.length+" tiendas":tiendas[mejor.i];
    const ubicacion=nodo("small",lugar+" · "+vigencia(mejor.p));
    ubicacion.className="ubicacion";ubicacion.dataset.origen=empatadas.length>1?"varias":origenes[mejor.i];
    datos.append(ubicacion);
  }
  if(indicador){
    const d=mejor.p.detector;
    const sello=nodo("small",d.estado==="minimo"?"Mínimo histórico":estadosPrecio[d.estado]);
    sello.className="sello "+d.estado;sello.title=indicador.innerText||indicador.textContent;
    datos.append(sello);
  }
  if((mejor?.p.precioKilo || mejor?.p.precioUnidad)){
    const referencia=nodo("small",moneda.format(mejor.p.precioKilo || mejor.p.precioUnidad)+(mejor.p.precioKilo?" / kg":" / unidad"));
    referencia.className="precio-litro";
    datos.append(referencia);
  }
  if(fresca && mejor && !mejor.p.precioUnidad && !mejor.p.precioKilo && !mejor.p.precioLitro)datos.append(nodo("small","Sin medida comparable"));
  const porLitro=mejor?.p.precioLitro?mejor:comprables.find(o=>o.p.precioLitro>0);
  if(porLitro){
    const referencia=nodo("small",moneda.format(porLitro.p.precioLitro)+" / litro"+(porLitro.i!==mejor.i?" · "+tiendas[porLitro.i]:""));
    referencia.className="precio-litro";
    datos.append(referencia);
  }
  if(enSeccion && mejor){
    const unidad=mejor.p.bebida?.precioUnidad;
    if(unidad && mejor.p.bebida.unidades>1)datos.append(nodo("small",moneda.format(unidad)+" por unidad"));
    const precios=nodo("div");
    precios.className="precios-seccion";
    for(const {p,i} of comprables){
      const fila=nodo("div");
      fila.append(nodo("span",tiendas[i]),nodo("b",moneda.format(p.precio)));
      if(fresca && comprables.length>1 && (p.precioKilo || p.precioLitro || p.precioUnidad)){
        const medida=nodo("small",moneda.format(p.precioKilo || p.precioLitro || p.precioUnidad)+(p.precioKilo?" / kg":p.precioLitro?" / litro":" / unidad"));
        medida.className="medida";
        fila.append(medida);
      }
      if(p.anterior?.dia<p.observadoEn && p.anterior.precio>p.precio){
        fila.append(nodo("small","Bajó "+moneda.format(p.anterior.precio-p.precio)+" desde el "+fechaBreve(p.anterior.dia)));
      }
      precios.append(fila);
    }
    datos.append(precios);
  }
  const fav=botonFavorito(producto,completas);
  foto.append(fav);
  if(mejor?.p.detector?.variacion<0 && indicador && ["minimo","bajo"].includes(mejor.p.detector.estado)){
    const dto=nodo("span","↓ "+Math.abs(mejor.p.detector.variacion).toLocaleString("es-CL",{maximumFractionDigits:1})+" %");
    dto.className="ahorro rebaja-real";dto.title="Respecto al promedio de la tienda";foto.append(dto);
  }else if(diferencia>0){const ahorro=nodo("span","Dif. "+moneda.format(diferencia));ahorro.className="ahorro";ahorro.title="Diferencia entre el mayor y el menor precio mostrado";foto.append(ahorro)}
  if(completas.some(p=>p?.muestra)) datos.append(nodo("small","Muestra local"));

  const paraDetalle=seleccionadas?completas.map((p,i)=>({p,i})).filter(o=>o.p && seleccionadas.has(origenes[o.i])):presentes;
  const cantidad=preciosComparables(paraDetalle).length;
  const comparar=nodo("button",cantidad>1?"Comparar ("+cantidad+")":"Ver detalle");
  comparar.setAttribute("aria-haspopup","dialog");
  comparar.setAttribute("aria-label",comparar.textContent+" · "+producto.nombre);
  comparar.onclick=()=>abrirDetalle(producto,paraDetalle);
  const acciones=nodo("div"); acciones.className="acciones";
  acciones.append(comparar,controlCantidad(producto));
  datos.append(acciones);
  if(!producto.imagen)foto.prepend(nodo("small","Sin imagen"));
  ficha.append(foto,datos); return ficha;
}

let ocultarMensaje;
function controlCantidad(producto, editable=false){
  const control=nodo("div"), menos=nodo("button","−"), valor=nodo(editable?"input":"span"), mas=nodo("button");
  control.className="control-cantidad";
  control.dataset.producto=producto.id;
  control.dataset.nombre=producto.nombre;
  control.setAttribute("role","group");
  control.setAttribute("aria-label","Cantidad de "+producto.nombre);
  menos.type=mas.type="button";
  if(editable){
    valor.type="number";
    valor.inputMode="numeric";
    valor.min="1";
    valor.setAttribute("aria-label","Cantidad de "+producto.nombre);
    valor.onchange=()=>{
      const cantidad=valor.valueAsNumber;
      if(!Number.isSafeInteger(cantidad) || cantidad<1){
        actualizarControl(control);
        return;
      }
      cambiarCantidad(producto,cantidad-producto.cantidad);
    };
    valor.onkeydown=e=>{if(e.key==="Enter")valor.blur()};
  }
  menos.onclick=()=>{
    ajustarYConfirmar(producto,-1);
    if(!editable && menos.hidden)mas.focus({preventScroll:true});
  };
  mas.onclick=()=>ajustarYConfirmar(producto,1);
  control.append(menos,valor,mas);
  actualizarControl(control);
  return control;
}
function ajustarYConfirmar(producto,cambio){
  cambiarCantidad(producto,cambio);
  if(el("canasta").open)return;
  const exceso=el("presupuesto-lista").classList.contains("excedido");
  const mensaje=el("aviso-canasta").textContent+(exceso?" · "+el("saldo-lista").textContent:"");
  if(explorar.open){avisarExtra(mensaje);return}
  clearTimeout(ocultarMensaje);
  el("confirmacion").textContent=mensaje;
  ocultarMensaje=setTimeout(()=>el("confirmacion").textContent="",2500);
}
function abrirDetalle(producto,presentes){
  el("nombre-detalle").textContent=producto.nombre;
  const detalle=el("precios-detalle");
  detalle.replaceChildren();
  const precios=preciosComparables(presentes);
  const corte=precios[0]?.p.observadoEn;
  presentes=[...precios,...presentes.filter(o=>!precios.includes(o))];
  if(precios.length){
    const mejor=precios[0].p, diferencia=precios.at(-1).p.precio-mejor.precio;
    const resumen=nodo("div");resumen.className="resumen-precio";
    const tiendasMin=precios.filter(o=>o.p.precio===mejor.precio).map(o=>tiendas[o.i]);
    resumen.append(nodo("small",(window.copiaLocal?"Copia":vigencia(mejor))+" · "+fechaBreve(corte)+" · Precios web"),
      nodo("strong",moneda.format(mejor.precio)+" en "+tiendasMin.join(", ")),
      nodo("span",precios.length===1?"Una tienda con precio en esa fecha":diferencia?
        "Ahorras "+moneda.format(diferencia)+" frente a "+tiendas[precios.at(-1).i]+" por envase":"Todas registraron el mismo precio"));
    detalle.append(resumen);
  }else detalle.append(nodo("small","Sin precios recientes para comparar."));
  detalle.append(nodo("small","Confirma el precio y el stock en la tienda."));
  const comparar=precios.length>1 && precios.every(o=>o.p.observadoEn===precios[0].p.observadoEn);
  for(const {p,i} of presentes){
    const seccion=nodo("section"),fila=nodo("div"),nombre=nodo("a",tiendas[i]);
    seccion.className="cadena-detalle";
    fila.className="precio-cadena";
    nombre.setAttribute("aria-label","Ver producto en "+tiendas[i]+" (nueva pestaña)");
    if(comparar && publicadoConPrecio(p) && p.observadoEn===corte && p.precio===precios[0].p.precio){
      seccion.classList.add("mejor-precio");
      seccion.append(nodo("strong",precios.at(-1).p.precio===p.precio?"Mismo precio":"Menor precio"));
    }
    nombre.href=p.url; nombre.target="_blank"; nombre.rel="noopener";
    fila.append(nombre,nodo("b",publicadoConPrecio(p)?moneda.format(p.precio):p.disponibilidad==="agotado"?"Agotado":"Sin precio"));
    const unidad=p.precioKilo?"kg":p.precioLitro?"litro":p.precioUnidad?"unidad":"";
    const medida=publicadoConPrecio(p)&&unidad?moneda.format(p.precioKilo||p.precioLitro||p.precioUnidad)+" / "+unidad+" · ":"";
    seccion.append(fila);
    const datos=[];
    if(medida)datos.push(medida.slice(0,-3));
    if(p.observadoEn!==corte||!publicadoConPrecio(p))datos.push(window.copiaLocal?fechaBreve(p.observadoEn):vigencia(p)+" · "+fechaBreve(p.observadoEn));
    else if(p.precio>precios[0].p.precio)datos.push("+"+moneda.format(p.precio-precios[0].p.precio)+" vs. mínimo");
    if(datos.length)seccion.append(nodo("small",datos.join(" · ")));
    if(p.previa&&publicadoConPrecio(p)){
      const cambio=p.precio-p.previa.precio;
      seccion.append(nodo("small",(cambio===0?"Sin cambio":(cambio>0?"Subió ":"Bajó ")+moneda.format(Math.abs(cambio)))+" desde el "+fechaBreve(p.previa.dia)));
    }
    for(const [n,v] of (p.variantes??[]).entries()){
      const enlace=nodo("a","Otra ficha de la tienda ↗");
      enlace.href=v.url;enlace.target="_blank";enlace.rel="noopener";
      const ver=nodo("button","Historial de ficha "+(n+2));
      ver.onclick=()=>mostrarHistorial(p.nombre,[{id:v.id,origen:origenes[i],nombre:tiendas[i]}]);
      const extra=nodo("small");extra.className="otra-ficha";extra.append(enlace,ver);seccion.append(extra);
    }
    const indicador=indicadorPrecio(p,true);
    if(indicador){
      const mas=nodo("details");
      mas.append(nodo("summary","Evolución del precio"),indicador);
      seccion.append(mas);
    }
    detalle.append(seccion);
  }
  const historial=el("ver-historial");
  historial.disabled=!!window.copiaLocal||presentes.every(({p})=>p.muestra);
  historial.textContent=window.copiaLocal?"Historial disponible en línea":historial.disabled?"Muestra sin historial":"Ver historial de precios";
  historial.onclick=()=>mostrarHistorial(producto.nombre,presentes.map(({p,i})=>({id:p.id,origen:origenes[i],nombre:tiendas[i]})));
  el("detalle").showModal();el("detalle").scrollTop=0;
}
const claveFav="biobio.favoritos.1";
const favoritos=new Map();
const categorias={despensa:"Despensa",bebidas:"Bebidas",cervezas:"Cervezas",lacteos:"Lácteos",quesos:"Quesos",cecinas:"Cecinas",carnes:"Carnes",botilleria:"Botillería",limpieza:"Limpieza",congelados:"Congelados",frutas:"Frutas y verduras",panaderia:"Panadería",higiene:"Higiene",mascotas:"Mascotas","snacks":"Dulces y snacks","bebe":"Bebé y juegos","hogar":"Hogar y tecnología","huevos":"Huevos y mantequillas","postres":"Postres","preparados":"Comidas preparadas","vegetales":"Alternativas vegetales","refrigerados":"Refrigerados"};
let soloFav=false, turno=0, timer, categoria=esBebidas?"refrescos":enSeccion?claveSeccion:"";
function minimo(ofertas){
  const precios=ofertas.filter(disponible).map(p=>p.precio);
  return precios.length?Math.min(...precios):null;
}
function guardarFavoritos(){
  try{localStorage.setItem(claveFav,JSON.stringify([...favoritos]))}
  catch{el("aviso").textContent="Los favoritos solo se conservarán en esta pestaña."}
}
function registrar(ofertas){
  for(const p of ofertas)if(p){ofertasPorId.set(p.id,ofertas);for(const v of p.variantes??[])ofertasPorId.set(v.id,ofertas)}
}
function alertas(){
  el("favoritos").textContent="♥ Favoritos · "+favoritos.size;
  el("favoritos").setAttribute("aria-pressed",String(soloFav));
  el("fav-movil").setAttribute("aria-pressed",String(soloFav));
  el("inicio-movil").setAttribute("aria-pressed",String(document.body.classList.contains("es-portada")));
  const cambios=[];
  for(const [id,antes] of favoritos){
    const grupo=ofertasPorId.get(id);
    if(!grupo)continue;
    const actual=minimo(grupo);
    if(actual!==null && antes!==null && actual<antes)
      cambios.push(grupo.find(Boolean).nombre+" bajó "+moneda.format(antes-actual)+" desde que lo guardaste.");
    if(antes===null && actual!==null){favoritos.set(id,actual);guardarFavoritos()}
  }
  el("bajas").replaceChildren(...cambios.map(x=>nodo("p",x)));
  el("bajas").hidden=!cambios.length;
}
async function pedir(q){
  const r=await consultarCanasta(q.has("portada")?"/api/portada":"/api/catalogo?"+q);
  if(r.status===429)throw new Error("limite",{cause:Number(r.headers.get("Retry-After"))||60});
  if(!r.ok)throw Error();
  return r.json();
}

const tira=el("categorias"), atras=el("retroceder"), adelante=el("avanzar");
function actualizarFlechas(){
  atras.disabled=tira.scrollLeft<1;
  adelante.disabled=tira.scrollWidth-tira.clientWidth-tira.scrollLeft<1;
}
function ajustarCategorias(){
  // Medir sin descontar las flechas evita que se queden visibles al ampliar.
  const cabe=tira.scrollWidth<=tira.parentElement.clientWidth+1;
  atras.hidden=adelante.hidden=cabe;
  actualizarFlechas();
}
for(const [boton,direccion] of [[atras,-1],[adelante,1]]){
  boton.onclick=()=>tira.scrollBy({left:direccion*tira.clientWidth*0.8,
    behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
tira.addEventListener("scroll",actualizarFlechas);
new ResizeObserver(ajustarCategorias).observe(tira.parentElement);
document.fonts.ready.then(ajustarCategorias);

function abrirFiltros(abierto){
  if(el("opciones").parentElement===el("lateral"))return;
  if(abierto)el("opciones").showModal();else el("opciones").close();
  el("alternar").setAttribute("aria-expanded",String(abierto));
}
el("alternar").onclick=()=>abrirFiltros(true);
el("listo").onclick=()=>{
  abrirFiltros(false);
  el("alternar").focus({preventScroll:true});
  el("estado").scrollIntoView({block:"nearest"});
};
function contarFiltros(){
  if(enSeccion)for(const btn of el("rapidos").children){
    btn.setAttribute("aria-pressed",String(el(btn.dataset.filtro).value===btn.value));
  }
  const cantidad=[...filtrosSeccion.map(id=>el(id).value),...marcasElegidas,...extrasActivos(),el("formato").value,
    el("detector").value,el("cobertura").value!=="todos",el("tiendas").querySelector("label:not([hidden]) input:not(:checked)")].filter(Boolean).length;
  el("activos").hidden=!cantidad;
  el("activos").textContent=String(cantidad);
}

const iconos={
  snacks:"M6 3h12v18H6zM6 8h12M6 13h12M12 3v10",
  bebe:"M12 3a9 9 0 1 0 .1 0M9 10v1m6-1v1m-6 4q3 3 6 0M12 3q-4 5 1 4",
  hogar:"M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9",
  huevos:"M12 2C8 2 5 11 5 15a7 7 0 0 0 14 0C19 11 16 2 12 2Z",
  postres:"M3 20h18L3 10zM3 10l8-6 10 16M3 15l18 5",
  preparados:"M2 18h20M4 15a8 8 0 0 1 16 0ZM12 7V4m-2 0h4",
  vegetales:"M3 21 15 9M6 18C0 4 14 7 21 3c-1 10-2 18-15 15Z",
  refrigerados:"M6 2h12v20H6zM6 10h12M9 6v1m0 6v3",
  frutas:"M12 8C2 3 1 14 7 21l5-1 5 1c6-7 5-18-5-13ZM12 8Q11 2 6 2M12 7Q13 1 19 2Q18 7 12 7",
  panaderia:"M5 19v-8C-1 8 4 3 12 3s13 5 7 8v8q0 2-2 2H7q-2 0-2-2ZM8 12l2-3m3 3 2-3",
  higiene:"M8 7h8l3 5v9H5v-9zM12 7V3H8h9l2 2M5 13h14M10 17h4",
  mascotas:"M12 11c-3 0-9 7-6 9 2 2 4-1 6-1s4 3 6 1c3-2-3-9-6-9ZM4 7a2 2 0 1 0 .1 0M9 3a2 2 0 1 0 .1 0M15 3a2 2 0 1 0 .1 0M20 7a2 2 0 1 0 .1 0",
  "":"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  despensa:"M6 3h12v4H6zM7 7l-2 4v8q0 2 2 2h10q2 0 2-2v-8l-2-4M5 12h14M5 17h14",
  lacteos:"M5 9l4-5h9l-4 5H5v12h14V9l-3-3M14 9v12M9 4V2h9v2",
  carnes:"M4 9c-5 6 2 14 8 10l8-7c5-6-4-13-10-8ZM10 11a2 2 0 1 0 0 .1M4 16q4 2 8-2l8-7",
  cervezas:"M4 7h12v14H4zM16 9h3q3 0 3 3v2q0 3-3 3h-3M8 11v6m4-6v6M4 7C0 3 6 1 8 4c1-4 7-3 7 0 4-1 4 4 1 3",
  quesos:"M3 11 16 4q5 2 5 7v9H3zM3 11h18M8 15h1m6 2h1",
  cecinas:"M4 12 13 3q8-2 8 8l-9 9M4 12c-5 5 3 13 8 8s-3-13-8-8ZM7 15h1m1 3h1",
  botilleria:"M3 3h12l-1 6q-5 7-10 0zM9 12v9m-4 0h8M19 3v18",
  bebidas:"M8 3h8v3H8zM9 6v3l-3 4v7q0 1 1 1h10q1 0 1-1v-7l-3-4V6M6 14h12M6 18h12",
  limpieza:"M4 4h11v4H9L4 6ZM10 8v4l-3 5v4h11v-6l-5-4V8M18 4l2-1m-2 4 2 1M5 7l-2 4",
  congelados:"M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4M18 19l-1-4 4-2M3 13l4 2-1 4M18 5l-1 4 4 2"
};
function iconoCategoria(k){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  const path=document.createElementNS(svg.namespaceURI,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",iconos[k]);
  svg.append(path);
  return svg;
}

const diaCorto=new Intl.DateTimeFormat("es-CL",{day:"numeric",month:"short",timeZone:"UTC"});
const fechaBreve=dia=>diaCorto.format(new Date(dia));
function destacado({p,i,dia,referencia,diferencia,otra,alternativa}){
  const boton=nodo("button");
  boton.type="button";
  boton.className="ver-precio";
  boton.setAttribute("aria-haspopup","dialog");
  const imagen=nodo("img");
  imagen.loading="lazy";
  imagen.alt="";
  if(p.imagen)imagen.src=p.imagen;
  imagen.onerror=()=>{imagen.hidden=true};
  const info=nodo("span"), valores=nodo("span");
  const baja=otra===undefined;
  const origen=baja?tiendas[i]+" · "+fechaBreve(dia)+" → "+vigencia(p):
    tiendas[i]+" vs. "+tiendas[otra]+" · "+vigencia(p);
  info.append(nodo("strong",p.nombre),nodo("small",origen));
  const precios=nodo("span");
  precios.append(nodo("b",moneda.format(p.precio)),nodo(baja?"s":"span",moneda.format(referencia)));
  const porcentaje=referencia>0?Math.round(diferencia*100/referencia):0;
  valores.append(nodo("b",(baja?"Bajó ":"Ahorra ")+moneda.format(diferencia)+(porcentaje>0?" · −"+porcentaje+" %":"")),precios);
  boton.append(imagen,info,valores);
  boton.onclick=()=>{
    if(baja)mostrarHistorial(p.nombre,[{id:p.id,origen:origenes[i],nombre:tiendas[i]}]);
    else abrirDetalle(p,[{p,i},{p:alternativa,i:otra}]);
  };
  return boton;
}
function presentarPortada({bajadas,ahorros}){
  for(const [id,items] of [["rebajas",bajadas],["ahorros",ahorros]]){
    const lista=el(id).querySelector("div");
    lista.replaceChildren(...items.map(filaExtra));
    const panel=el(id);
    panel.querySelector(".ver-mas").hidden=!items.length;
    const mensaje=id==="rebajas"?"Primera y última lectura en la misma tienda en 14 días.":"Diferencia entre cadenas para el mismo producto y día.";
    panel.querySelector("p").textContent=!window.copiaLocal&&items[0]?.p.antiguedad===1?"Precios de ayer · "+fechaBreve(items[0].p.observadoEn)+". "+mensaje:mensaje;
    if(!items.length)lista.append(nodo("p","Sin comparaciones disponibles por ahora."));
  }
  el("destacados").hidden=false;
  escaparate.portada();
}
const selectores=document.querySelectorAll(".selector-portada button");
for(const boton of selectores)boton.onclick=()=>{
  for(const opcion of selectores){
    opcion.setAttribute("aria-pressed",String(boton===opcion));
    el(opcion.getAttribute("aria-controls")).classList.toggle("elegido",boton===opcion);
  }
};

const explorar=el("explorar"), categoriaExtra=el("categoria-extra"), tiendaExtra=el("tienda-extra");
const listaExtra=el("lista-extra"), cargarExtra=el("cargar-extra");
let peticionExtra, paginaExtra=1;
let temporizadorExtra;
function avisarExtra(mensaje){
  clearTimeout(temporizadorExtra);
  el("aviso-extra").textContent=mensaje;
  temporizadorExtra=setTimeout(()=>el("aviso-extra").textContent="",2300);
}
function filaExtra(item){
  const {p,completas}=item;
  registrar(completas);
  const fila=nodo("div"), acciones=nodo("div");
  fila.className="fila-extra";
  acciones.className="acciones-extra";
  acciones.append(botonFavorito(p,completas),controlCantidad(p));
  fila.append(destacado(item),acciones);
  return fila;
}
async function cargarDestacados(reiniciar){
  peticionExtra?.abort();
  const consulta=new AbortController();
  peticionExtra=consulta;
  if(reiniciar){
    el("aviso-extra").textContent="";
    paginaExtra=1;
    listaExtra.replaceChildren();
    explorar.scrollTop=0;
  }
  const params=new URLSearchParams({tipo:explorar.dataset.tipo,categoria:categoriaExtra.value,
    origen:tiendaExtra.value,pagina:paginaExtra});
  const estado=el("cuenta-extra");
  estado.textContent="Buscando…";
  cargarExtra.disabled=true;
  cargarExtra.hidden=reiniciar;
  try{
    const respuesta=await consultarCanasta("/api/destacados?"+params,{signal:consulta.signal});
    if(!respuesta.ok)throw Error();
    const {items,total}=await respuesta.json();
    if(consulta.signal.aborted)return;
    const filas=items.map(filaExtra);
    listaExtra.append(...filas);
    const cantidad=listaExtra.childElementCount;
    estado.textContent=total?cantidad+" de "+total.toLocaleString("es-CL"):"Sin resultados";
    if(!total)listaExtra.append(nodo("p","Prueba con otra categoría o supermercado."));
    cargarExtra.hidden=cantidad>=total;
    cargarExtra.textContent="Cargar más";
    paginaExtra++;
    if(!reiniciar)filas[0]?.querySelector(".ver-precio").focus();
  }catch{
    if(consulta.signal.aborted)return;
    estado.textContent="No se pudo cargar la lista.";
    cargarExtra.hidden=false;
    cargarExtra.textContent="Reintentar";
  }finally{
    if(!consulta.signal.aborted)cargarExtra.disabled=false;
  }
}
function limpiarDestacados(){
  categoriaExtra.value=tiendaExtra.value="";
  cargarDestacados(true);
}
for(const boton of document.querySelectorAll(".ver-mas")){
  boton.onclick=()=>{
    explorar.dataset.tipo=boton.dataset.tipo;
    el("titulo-explorar").textContent=boton.parentElement.querySelector("h2").textContent;
    el("criterio").textContent=boton.dataset.tipo==="bajadas"?
      "Bajadas en los últimos 14 días. Elige una categoría para ordenarlas de mayor a menor en pesos.":
      "Elige dónde comprar más barato. Comparamos el mismo producto y día con otra cadena.";
    explorar.showModal();
    limpiarDestacados();
  };
}
el("cerrar-explorar").onclick=()=>explorar.close();
explorar.onclose=()=>peticionExtra?.abort();
el("limpiar-extra").onclick=limpiarDestacados;
categoriaExtra.onchange=tiendaExtra.onchange=()=>cargarDestacados(true);
cargarExtra.onclick=()=>cargarDestacados(false);

function preparar(d){
  origenes=d.tiendas.map(t=>t[0]);
  tiendas=d.tiendas.map(([,n])=>n);
  if(enSeccion){
    for(const n of d.packs??[])if(![...el("pack").options].some(o=>o.value===String(n)))el("pack").add(new Option(n===1?"Individual":"Pack de "+n,n));
    const canales=d.tiendas.filter(([o])=>d.canalesSeccion.includes(o));
    const botones=el("cadenas-seccion");
    const grupos=new Map([["Todas",canales.map(([o])=>o)]]);
    for(const [o,n] of canales){
      const cadena=n;
      if(!grupos.has(cadena))grupos.set(cadena,[]);
      grupos.get(cadena).push(o);
    }
    for(const [nombre,ids] of grupos){
      const boton=nodo("button",nombre);
      boton.type="button";
      boton.dataset.canales=ids.join(",");
      boton.onclick=()=>{
        for(const check of el("tiendas").querySelectorAll("input"))check.checked=ids.includes(check.value);
        pagina=1;mostrar();
      };
      botones.append(boton);
    }
  }
  for(const [o] of d.activas){
    tiendaExtra.add(new Option(tiendas[origenes.indexOf(o)],o));
    const label=nodo("label"),check=nodo("input");
    check.type="checkbox";check.setAttribute("form","filtros");check.defaultChecked=true;check.value=o;
    label.append(check,tiendas[origenes.indexOf(o)]);
    if(enSeccion && !d.canalesSeccion.includes(o)){label.hidden=true;check.defaultChecked=false}
    el("tiendas").append(label);
  }
  for(const btn of tira.children){
    const k=btn.dataset.categoria;
    const clave=k==="bebidas"?"refrescos":k;
    btn.hidden=!!k&&!d.categorias.includes(clave);
    if(k&&!btn.hidden)categoriaExtra.add(new Option(categorias[k],clave));
  }
  ajustarCategorias();
  if(d.muestra)el("aviso").textContent="Vista previa · Muestras locales y precios de Atlas";
  iniciarCanasta([]);
  accesosTiendas(d.activas);
}
const anchoPasillos=matchMedia("(min-width: 960px)");
const carrusel=tira.parentElement,menuPasillos=el("menu-pasillos");
function situarPasillos(){
  const inicio=document.body.classList.contains("es-portada");
  const lateral=!inicio&&anchoPasillos.matches;
  const abrir=el("abrir-pasillos");
  el("contenido").classList.toggle("con-pasillos",lateral);
  el("lateral").hidden=!lateral;
  escaparate.adaptar(lateral);
  abrir.hidden=inicio||lateral;
  const nombrePasillo=categorias[esBebidas?"bebidas":categoria]??"Todo";
  abrir.textContent="☰ "+(nombrePasillo==="Todo"?"Categorías":nombrePasillo);
  abrir.setAttribute("aria-label","Categorías · "+nombrePasillo);
  if(inicio||lateral)menuPasillos.close();
  const destino=inicio?el("filtros"):lateral?el("lateral").firstElementChild:menuPasillos;
  if(carrusel.parentElement!==destino){
    if(inicio)el("rotulo-inicio").after(carrusel);
    else destino.append(carrusel);
    tira.scrollLeft=0;
    if(lateral)requestAnimationFrame(centrarPasillo);
    ajustarCategorias();
  }
}
function centrarPasillo(){
  const act=tira.querySelector('[aria-pressed=true]');
  if(act)tira.scrollTop+=act.getBoundingClientRect().top-tira.getBoundingClientRect().top-tira.clientHeight/2+act.offsetHeight/2;
}
el("abrir-pasillos").onclick=()=>{menuPasillos.showModal();centrarPasillo()};
el("cerrar-pasillos").onclick=()=>menuPasillos.close();
anchoPasillos.addEventListener("change",situarPasillos);
function prepararCategorias(){
  for(const [k,v] of Object.entries({"":"Todo",...categorias})){
    if(k==="cervezas"||k==="botilleria")continue;
    const btn=nodo("button",v);
    btn.dataset.categoria=k;
    btn.prepend(iconoCategoria(k));ilustrar(btn,k);
    btn.type="button";
    btn.setAttribute("aria-pressed",String(k===(esBebidas?"bebidas":categoria)));
    btn.onclick=()=>{
      menuPasillos.close();
      if(enSeccion&&k===claveSeccion)return;
      if(k==="cervezas" || k==="bebidas" || Object.hasOwn(seccionesFrescas,k)){location.assign("/"+k);return}
      if(enSeccion){location.assign("/?catalogo=1"+(k?"&categoria="+k:""));return}
      catalogoAbierto=true;marcasElegidas.clear();categoria=k;
      window.scrollTo(0,0);
      tira.scrollLeft+=btn.offsetLeft-tira.offsetLeft-(tira.clientWidth-btn.offsetWidth)/2;
      for(const otro of el("categorias").children)otro.setAttribute("aria-pressed",String(otro===btn));
      el("marca").value=el("formato").value="";
      pagina=1;mostrar();
    };
    el("categorias").append(btn);
  }
  ajustarCategorias();
}
const campo=el("buscar"), listaSugerencias=el("sugerencias");
let opcion=-1, permitirLista=false;
function cerrarLista(){
  permitirLista=false;
  listaSugerencias.hidden=true;
  campo.setAttribute("aria-expanded","false");
  campo.removeAttribute("aria-activedescendant");
  opcion=-1;
}
function elegir(nombre){
  cerrarLista();
  recordar(nombre);campo.value=nombre;
  campo.focus();cerrarLista();
  clearTimeout(timer);
  pagina=1;
  mostrar();
}
campo.onblur=cerrarLista;
campo.onkeydown=e=>{
  if(e.key==="Enter" && opcion<0){e.preventDefault();recordar(campo.value);cerrarLista();clearTimeout(timer);pagina=1;mostrar();return}
  if(listaSugerencias.hidden)return;
  const items=listaSugerencias.children;
  if(e.key==="Escape"){e.preventDefault();cerrarLista()}
  if(e.key==="Enter"&&opcion>=0){e.preventDefault();items[opcion].click()}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();
    const paso=e.key==="ArrowDown"?1:-1;
    opcion=opcion<0?(paso>0?0:items.length-1):(opcion+paso+items.length)%items.length;
    Array.from(items).forEach((item,i)=>item.setAttribute("aria-selected",String(i===opcion)));
    campo.setAttribute("aria-activedescendant",items[opcion].id);
    items[opcion].scrollIntoView({block:"nearest"});
  }
};
async function mostrar(ampliar=false){
  contarFiltros();
  el("reintentar").hidden=true;
  el("sin-resultados").hidden=true;
  const actual=++turno;
  const q=new URLSearchParams({pagina,categoria});
  for(const id of ["buscar","formato","orden","cobertura","detector",...filtrosSeccion])q.set(id,el(id).value);
  if(canalesIniciales)q.set("tiendas",[...canalesIniciales].join(","));
  else if(tiendas.length)q.set("tiendas",[...el("tiendas").querySelectorAll("input:checked")].map(c=>c.value).join(","));
  aplicarExtras(q);
  if(el("error-rango").textContent){
    el("estado").textContent=el("error-rango").textContent;
    el("listo").textContent="Revisa los precios";
    el("lista").replaceChildren();
    el("lista").setAttribute("aria-busy","false");
    el("compartir-busqueda").disabled=true;
    el("anterior").disabled=el("siguiente").disabled=true;
    el("pagina").textContent="";
    const ampliarBoton=el("ampliar");
    if(ampliarBoton)ampliarBoton.hidden=true;
    return;
  }
  if(!canalesIniciales && !catalogoAbierto && !enSeccion && !soloFav && pagina===1 && !categoria && !campo.value.trim() && el("activos").hidden && el("orden").value==="comparables")
    q.set("portada","1");
  document.body.classList.toggle("es-portada",q.has("portada"));
  situarPasillos();
  if(!enSeccion)document.querySelector(".portada").hidden=!q.has("portada");
  document.body.classList.remove("cargada");
  if(!q.has("portada"))el("destacados").hidden=true;
  if(soloFav)q.set("ids",[...favoritos.keys()].join(","));
  el("lista").setAttribute("aria-busy","true");
  el("compartir-busqueda").disabled=true;
  el("estado").textContent=q.has("portada")?"Cargando ofertas y precios…":"Buscando precios…";
  try{
    const d=await pedir(q);
    if(actual!==turno)return;
    const inicial=!tiendas.length;
    if(inicial){
      preparar(d);
      restaurarCanales();
    }
    if(q.has("portada")){
      el("lista").replaceChildren();
      el("lista").setAttribute("aria-busy","false");
      el("estado").textContent="";
      el("corregida").replaceChildren();
      cerrarLista();
      reflejarConsulta(q,d);
      document.body.classList.add("cargada");
      presentarPortada(d.portada);
      ofertasInicio(d.oportunidades);
      alertas();
      void resumenBasicos().catch(()=>{});
    }
    if(inicial){
      const ids=[...new Set([...favoritos.keys(),...misListas.flatMap(lista=>lista.lineas.map(l=>l.id))])].filter(id=>/^[0-9a-f]{24}$/.test(id));
      for(let i=0;i<ids.length;i+=100){
        const listas=await pedir(new URLSearchParams({modo:"listas",ids:ids.slice(i,i+100).join(",")}));
        listas.forEach(registrar);
      }
      dibujarLineas(el("lineas-canasta"));
      dibujarCanasta();
      if(actual!==turno){alertas();return}
    }
    if(q.has("portada")){alertas();return}
    if(enSeccion){
      const elegidas=[...el("tiendas").querySelectorAll("input:checked")].map(c=>c.value);
      for(const btn of el("cadenas-seccion").children){
        const canales=btn.dataset.canales.split(",");
        btn.setAttribute("aria-pressed",String(canales.length===elegidas.length && canales.every(o=>elegidas.includes(o))));
      }
    }
    for(const f of d.filas)registrar(f.completas);
    alertas();
    sugerencias(d);
    finalizarVista(d,q);
    el("compartir-busqueda").disabled=false;
    pagina=d.pagina;
    pintarMarcas(d.marcas);
    const formato=el("formato").value;
    el("formato").replaceChildren(new Option("Todos los formatos",""),...d.formatos.map(f=>new Option(etiquetaFormato(f),f)));
    if(formato && !d.formatos.includes(formato))el("formato").add(new Option(etiquetaFormato(formato),formato));
    el("formato").value=formato;
    contarFiltros();
    const seleccionadas=q.get("detector")?new Set((q.get("tiendas")??origenes.join(",")).split(",")):null;
    const fichas=el("error-rango").textContent?[]:d.filas.map(f=>tarjeta(f,seleccionadas));
    fichas.slice(0,ampliar?0:4).forEach(f=>{
      const imagen=f.querySelector(".foto img");
      if(imagen){imagen.loading="eager";imagen.fetchPriority="high"}
    });
    if(ampliar)el("lista").append(...fichas);
    else el("lista").replaceChildren(...fichas);
    escaparate.catalogo(d,actual,ampliar);
    el("estado").textContent=el("error-rango").textContent || (d.total?d.total.toLocaleString("es-CL")+(d.total===1?" producto":" productos")+(fresca?({kilo:" · Con peso indicado",litro:" · Con volumen indicado",unidad:" · Con cantidad indicada"}[el("orden").value]??""):""):
      soloFav&&!favoritos.size?"Guarda productos con el corazón para ver aquí sus bajadas de precio.":
      el("detector").value?"Sin coincidencias con este historial y los filtros elegidos. Prueba «Todos los precios».":
      enSeccion && el("rebaja").value==="1"?"Sin bajas verificadas en los últimos 14 días con estos filtros. Desactiva Rebajas para ver todos los precios.":
      fresca && ["litro","kilo","unidad"].includes(el("orden").value)?
        "Sin productos para comparar por "+el("orden").value+" con estos filtros. Elige «Comparables primero» para ver todos los formatos.":
      "Sin resultados. Prueba con otros filtros.");
    el("pagina").textContent=d.paginas?pagina+" de "+d.paginas:"";
    el("anterior").disabled=pagina===1;
    el("siguiente").disabled=pagina>=d.paginas;
  }catch(error){
    if(actual!==turno)return;
    el("lista").setAttribute("aria-busy","false");
    if(ampliar){
      pagina=Math.max(1,pagina-1);
      const boton=el("ampliar");
      if(boton){
        boton.disabled=false;
        el("compartir-busqueda").disabled=false;
        el("listo").textContent="Cerrar filtros";
        document.body.classList.add("cargada");
        el("estado").textContent=error?.message==="limite"?"Demasiadas consultas. Vuelve a intentar en "+error.cause+" segundos.":"No se pudieron cargar más productos. Inténtalo nuevamente.";
        return;
      }
    }
    el("reintentar").hidden=false;
    el("listo").textContent="Cerrar filtros";
    document.body.classList.remove("cargada");
    el("destacados").hidden=true;
    el("lista").replaceChildren();
    el("estado").textContent=error?.message==="limite" ? "Demasiadas consultas. Vuelve a intentar en "+error.cause+" segundos." : "No se pudieron cargar los precios. Revisa tu conexión y vuelve a intentar.";
  }
}
try{
 for(const [id,p] of JSON.parse(localStorage.getItem(claveFav)??"[]"))
   if(/^[0-9a-f]{24}$/.test(id)&&(p===null||Number.isSafeInteger(p)))favoritos.set(id,p);
}catch{}
el("reintentar").onclick=()=>mostrar();
el("favoritos").onclick=()=>{soloFav=!soloFav;pagina=1;mostrar();window.scrollTo(0,0)};
function navegar(favoritos){
  if(soloFav!==favoritos){
    soloFav=favoritos;
    pagina=1;
    mostrar();
  }
  cerrarLista();
  abrirFiltros(false);
  el("filtros").scrollIntoView();
}
el("fav-movil").onclick=()=>navegar(!soloFav);
el("inicio-movil").onclick=()=>location.assign("/");
el("filtros").onsubmit=e=>e.preventDefault();
el("filtros").oninput=e=>{
  cerrarLista();
  if(e.target===el("detector")){
    const orden=el("orden");
    if(["minimo","ofertas"].includes(e.target.value)){
      if(orden.value==="comparables")orden.value="descuento";
    }else if(orden.value==="descuento")orden.value="comparables";
  }
  if(e.target===campo){el("marca").value="";permitirLista=true;window.scrollTo(0,0)}
  if(e.target===campo)el("formato").value="";
  if(e.target===el("marca"))return;
  clearTimeout(timer);turno++;pagina=1;
  timer=setTimeout(mostrar,["buscar","marca"].includes(e.target.id)?220:0);
};
el("limpiar").onclick=()=>{
  clearTimeout(timer);
  cerrarLista();
  el("filtros").reset();
  campo.value=el("marca").value=el("desdePrecio").value=el("hastaPrecio").value="";
  el("disponible").checked=false;
  for(const id of ["formato","cobertura","detector",...filtrosSeccion])el(id).selectedIndex=0;
  for(const check of el("tiendas").querySelectorAll("input"))check.checked=check.defaultChecked;
  canalesIniciales=null;
  marcasElegidas.clear();soloFav=false;if(enSeccion){pagina=1;mostrar()}else el("categorias").firstChild?.click()};
for(const [id,salto] of [["anterior",-1],["siguiente",1]])el(id).onclick=()=>{
 pagina+=salto;mostrar();el("estado").scrollIntoView();
};
if(enSeccion){
  const plantilla=fresca?"frescos":esBebidas?"bebidas":"cerveza";
  document.title=categorias[claveSeccion]+" · Canasta Biobío";
  document.body.classList.add("seccion-catalogo");
  document.querySelector(".portada").replaceWith(el("cabecera-"+plantilla).content.cloneNode(true));
  if(fresca){
    const barra=document.querySelector(".barra-seccion");
    barra.classList.add(claveSeccion);
    barra.querySelector("h1").textContent=categorias[claveSeccion];
    barra.querySelector("p").textContent=fresca.texto;
    for(const dibujo of barra.querySelectorAll("[data-categoria]")){
      if(dibujo.dataset.categoria!==claveSeccion)dibujo.remove();
    }
    for(const [id,[titulo,opciones]] of Object.entries(fresca.filtros)){
      const label=nodo("label",titulo),select=nodo("select");
      select.id=id;
      select.add(new Option("Sin filtro",""));
      for(const [valor,nombre] of Object.entries(opciones))select.add(new Option(nombre,valor));
      label.append(select);
      el("tiendas").before(label);
    }
  }
  const cadenas=nodo("div");
  cadenas.id="cadenas-seccion";
  cadenas.setAttribute("role","group");
  cadenas.setAttribute("aria-label","Supermercados");
  document.querySelector(".carrusel").after(cadenas);
  if(!fresca)el("tiendas").before(el("opciones-"+plantilla).content.cloneNode(true),el("opciones-comunes").content.cloneNode(true));
  el("tiendas").before(el("opciones-precio").content.cloneNode(true));
  const rapidos=nodo("div");
  rapidos.id="rapidos";
  rapidos.setAttribute("role","group");
  rapidos.setAttribute("aria-label","Filtros rápidos");
  cadenas.after(rapidos);
  const accesos=fresca?fresca.accesos:esBebidas?
    [["Aguas","tipo","agua"],["Jugos","tipo","jugo"],["Energéticas","tipo","energia"],["Sin azúcar","azucar","sin"]]:
    [["Lager","estilo","lager"],["IPA","estilo","ipa"],["Sin alcohol","alcohol","sin"],["En lata","envase","lata"]];
  for(const [nombre,id,valor] of [...accesos,["Rebajas","rebaja","1"]]){
    const btn=nodo("button",nombre);
    btn.type="button";
    const icono=iconoCategoria(claveSeccion);
    const trazos={rebaja:"M4 5l7 7 4-4 6 9m-7 0h7v-7",alcohol:"M3 3l18 18M6 3h12v6a6 6 0 0 1-12 0zM12 15v6m-4 0h8",envase:"M7 3h10v18H7zM7 6h10M7 18h10"};
    if(trazos[id])icono.querySelector("path").setAttribute("d",trazos[id]);
    btn.prepend(icono);
    btn.dataset.filtro=id;
    btn.value=valor;
    btn.onclick=()=>{
      const campo=el(id);
      campo.value=campo.value===valor?"":valor;
      campo.dispatchEvent(new Event("input",{bubbles:true}));
    };
    rapidos.append(btn);
  }
  campo.placeholder="Buscar "+categorias[claveSeccion].toLowerCase()+" o marcas…";
  const orden=el("orden");
  if(fresca){
    const litro=orden.querySelector('[value="litro"]');
    if(["lacteos","limpieza","congelados"].includes(claveSeccion))litro.textContent="Menor precio por litro";
    else litro.remove();
    orden.add(new Option("Menor precio por kg","kilo"));
    if(claveSeccion==="limpieza")orden.add(new Option("Menor precio por unidad","unidad"));
  }else{
    orden.add(new Option("Menor precio por unidad","unidad"));
    orden.querySelector('[value="litro"]').defaultSelected=true;
    orden.value="litro";
  }
  abrirFiltros(false);
}
// Al volver con el navegador, recuperar canasta y favoritos modificados en la otra página.
window.addEventListener("pageshow",evento=>{
  if(evento.persisted)location.reload();
});

iniciarInterfaz();
escaparate.iniciar();
prepararCategorias();
mostrar();

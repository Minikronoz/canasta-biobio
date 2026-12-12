const el = id => document.getElementById(id);
const origenes = ["hualpen","collao","unimarc-web"];
const tiendas = ["Jumbo Hualpén", "Santa Isabel Collao", "Unimarc · Web general"];
const moneda = new Intl.NumberFormat("es-CL", {style:"currency", currency:"CLP"});
const fecha = new Intl.DateTimeFormat("es-CL", {dateStyle:"short",timeStyle:"short",timeZone:"America/Santiago"});
const texto = s => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const disponible = p => (p?.disponibilidad === "disponible" || p?.disponibilidad === "publicado") && Number.isFinite(p.precio);
let catalogo = [], pagina = 1;

function agrupar(catalogos) {
  const grupos = new Map();
  catalogos.forEach((productos, tienda) => {
    for (const p of productos) {
      const clave = JSON.stringify([texto(p.marca), texto(p.nombre)]);
      if (!grupos.has(clave)) grupos.set(clave,catalogos.map(()=>[]));
      grupos.get(clave)[tienda].push(p);
    }
  });
  const filas = [];
  function fila(ofertas) {
    const producto = ofertas.find(Boolean);
    filas.push({ofertas, formato: formatoProducto(producto.nombre), busqueda:texto(producto.nombre+" "+(producto.marca??""))});
  }
  for (const grupo of grupos.values()) {
    const productos = grupo.flat();
    const primero = productos[0];
    const mismaRuta = productos.every(p=>new URL(p.url).pathname===new URL(primero.url).pathname);
    if (grupo.every(lista=>lista.length<=1) && primero.marca && (mismaRuta || /\d/.test(primero.nombre))) {
      fila(grupo.map(lista=>lista[0]));
    } else {
      grupo.forEach((lista,i)=>lista.forEach(p=>fila(grupo.map((_,j)=>i===j?p:null))));
    }
  }
  return filas;
}
// Expresa el contenido total en ml, g o unidades para comparar formatos equivalentes.
function formatoProducto(nombre) {
  const cantidades = [...texto(nombre).matchAll(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(mililitros?|ml|cc|cl|litros?|lts?|l|kilogramos?|kilos?|kgs?|gramos?|grs?|g|unidades|unidad|unds?|uds?|un)\b/g)];
  if (cantidades.length !== 1) return "";
  const [medida, pack, valor, unidad] = cantidades[0];
  const resto = nombre.slice(cantidades[0].index + medida.length);
  const posterior = resto.match(/^\s*[x×]\s*(\d+)\b/i);
  if (pack && posterior) return "";
  const cantidad = Number(valor.replace(",", ".")) * Number(pack ?? posterior?.[1] ?? 1);
  const base = /^(ml|mililitro|cc|cl|l)/.test(unidad) ? "ml" : unidad.startsWith("u") ? "un" : "g";
  const escala = /^(l|k)/.test(unidad) ? 1000 : unidad === "cl" ? 10 : 1;
  return cantidad > 0 ? base + ":" + Math.round(cantidad * escala * 1000) / 1000 : "";
}

function etiquetaFormato(clave) {
  const [unidad, valor] = clave.split(":");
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
function tarjeta({producto,ofertas,diferencia}) {
  const ficha=nodo("article"), foto=nodo("div"), datos=nodo("div");
  foto.className="foto"; datos.className="datos";
  if(producto.imagen){const img=nodo("img"); img.src=producto.imagen; img.alt=""; img.loading="lazy"; foto.append(img);}
  datos.append(nodo("small",producto.marca),nodo("h2",producto.nombre));
  const presentes = ofertas.map((p,i)=>({p,i})).filter(o=>o.p);
  const comprables = presentes.filter(o=>disponible(o.p)).sort((a,b)=>a.p.precio-b.p.precio);
  const mejor = comprables[0];
  datos.append(nodo("b",mejor ? moneda.format(mejor.p.precio) : "Sin oferta disponible"));
  if(mejor) datos.append(nodo("small",diferencia===0?"Mismo precio en "+comprables.length+" tiendas":tiendas[mejor.i] + (mejor.p.disponibilidad === "publicado" ? " · Stock local sin confirmar" : "")));
  const detalle=nodo("details");
  detalle.append(nodo("summary","Ver ofertas ("+presentes.length+")"));
  presentes.forEach(({p,i})=>{
    const bloque=nodo("div"); bloque.className="oferta";
    const nombre=nodo(p?"a":"span",tiendas[i]);
    if(p){nombre.href=p.url; nombre.target="_blank"; nombre.rel="noopener";}
    bloque.append(nombre,nodo("b",p?.precio!=null?moneda.format(p.precio):p?"Sin precio":"Sin registro"));
    if(p?.precioLitro>0) bloque.append(nodo("small",moneda.format(p.precioLitro)+" / litro · "+(p.precioLitroPublicado?"Publicado":"Calculado")));
    if(p) bloque.append(nodo("small",({publicado:"Precio web · Stock local sin confirmar",disponible:"Disponible",agotado:"Agotado",desconocida:"Sin confirmar"})[p.disponibilidad]+" · "+fecha.format(new Date(p.observadoEn))));
    detalle.append(bloque);
  });
  datos.append(detalle);
  const historial=nodo("button","Historial de precio");
  historial.onclick=()=>mostrarHistorial(producto.nombre,presentes.map(({p,i})=>({id:p.id,origen:origenes[i],nombre:tiendas[i]})));
  const agregar = nodo("button", "Agregar a mi canasta");
  agregar.onclick = () => agregarACanasta(producto);
  datos.append(historial, agregar);
  ficha.append(foto,datos); return ficha;
}
let candidatas = [];
let marcas = new Map();

function actualizarMarcas() {
  const palabras = texto(el("buscar").value).split(/\s+/);
  const ambos = el("cobertura").value === "ambos";
  const seleccion = [...el("tiendas").querySelectorAll("input")].map(c => c.checked);
  const totalElegidas = seleccion.filter(Boolean).length;
  candidatas = [];
  for (const fila of catalogo) {
    if (!palabras.every(p => fila.busqueda.includes(p))) continue;
    const ofertas = fila.ofertas.map((p,i) => seleccion[i] ? p : null);
    const producto = ofertas.find(Boolean);
    if (!producto) continue;
    const precios = ofertas.filter(disponible).map(p => p.precio);
    if (ambos && precios.length !== totalElegidas) continue;
    const precio = precios.length ? Math.min(...precios) : null;
    const diferencia = precios.length >= 2 ? Math.max(...precios) - precio : null;
    candidatas.push({producto, ofertas, precio, diferencia, formato: fila.formato});
  }
  marcas.clear();
  for (const {producto} of candidatas) {
    const clave = texto(producto.marca);
    if (clave) marcas.set(clave, producto.marca.trim());
  }
  const nombres = [...marcas.values()].sort((a,b) => a.localeCompare(b,"es"));
  el("marcas").replaceChildren(...nombres.map(nombre => new Option(nombre,nombre)));
  const consulta = texto(el("marca").value);
  if (consulta && ![...marcas.keys()].some(m => m.includes(consulta))) el("marca").value = "";
}

function mostrar() {
  const consulta = texto(el("marca").value);
  const exacta = marcas.has(consulta);
  let filas = candidatas.filter(({producto}) => {
    const marca = texto(producto.marca);
    return exacta ? marca === consulta : marca.includes(consulta);
  });
  const selector = el("formato");
  const anterior = selector.value;
  const formatos = [...new Set(filas.map(f => f.formato).filter(Boolean))].sort((a,b) => {
    const [ua,va] = a.split(":"), [ub,vb] = b.split(":");
    return ua.localeCompare(ub) || Number(va) - Number(vb);
  });
  selector.replaceChildren(new Option("Todos los formatos",""), ...formatos.map(f => new Option(etiquetaFormato(f),f)));
  if (formatos.includes(anterior)) {
    selector.value = anterior;
    filas = filas.filter(f => f.formato === anterior);
  }
  const orden=el("orden").value;
  filas.sort((a,b)=>{
    if (orden === "menor" || orden === "mayor") {
      if ((a.precio === null) !== (b.precio === null)) return a.precio === null ? 1 : -1;
      if (a.precio !== b.precio) return orden === "menor" ? a.precio - b.precio : b.precio - a.precio;
    } else if(orden!=="nombre"){
      const prioridad=Number(b.diferencia!==null)-Number(a.diferencia!==null);
      if(prioridad)return prioridad;
      if(orden==="ahorro" && a.diferencia!==b.diferencia)return b.diferencia-a.diferencia;
    }
    return a.producto.nombre.localeCompare(b.producto.nombre,"es");
  });
  const paginas=Math.ceil(filas.length/24);
  el("estado").textContent=filas.length?filas.length.toLocaleString("es-CL")+" productos":"Sin resultados para esta búsqueda.";
  el("lista").replaceChildren(...filas.slice((pagina-1)*24,pagina*24).map(tarjeta));
  el("pagina").textContent=paginas?pagina+" de "+paginas:"";
  el("anterior").disabled=pagina<=1; el("siguiente").disabled=pagina>=paginas;
}
async function iniciar(){
  try{
    const datos=await Promise.all(origenes.map(async origen=>{
      const r=await fetch("/api/productos?origen="+origen);
      if(!r.ok)throw new Error();
      return r.json();
    }));
    tiendas.forEach(nombre => {
      const etiqueta = nodo("label"), casilla = nodo("input");
      casilla.type = "checkbox";
      casilla.checked = true;
      etiqueta.append(casilla, nombre);
      el("tiendas").append(etiqueta);
    });
    catalogo=agrupar(datos);
    iniciarCanasta(catalogo);
    actualizarMarcas();
    el("filtros").oninput = evento => {
      if (evento.target.id === "buscar" || evento.target.id === "cobertura" || evento.target.closest("#tiendas")) actualizarMarcas();
      pagina = 1;
      mostrar();
    };
    el("anterior").onclick=()=>{pagina--;mostrar();};
    el("siguiente").onclick=()=>{pagina++;mostrar();};
    mostrar();
  }catch{el("estado").textContent="No se pudieron cargar los precios. Recarga la página para volver a intentar.";}
}
el("filtros").onsubmit=e=>e.preventDefault();
iniciar();

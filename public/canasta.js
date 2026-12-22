const claveCanasta = "canasta-biobio.lista.v1";
const ofertasPorId = new Map();
let lineasCanasta = [];

function iniciarCanasta(filas) {
  iniciarMisListas();
  iniciarLista();
  const panel = el("canasta");
  const limite = el("plan-limite");
  limite.onchange = () => {
    listaActiva.limite=limite.value;
    persistirListas();
    dibujarTotales();
    pintarComparacion();
  };
  const abrir = el("abrir-canasta");
  el("cesta-movil").disabled = false;
  el("deshacer-marcas").onclick=restaurarMarcas;
  el("cesta-movil").onclick = () => panel.showModal();
  panel.addEventListener("toggle",()=>{if(panel.open)dibujarTotales();else limpiarAlternativas()});
  abrir.disabled = false;
  abrir.onclick = () => panel.showModal();
  el("cerrar-canasta").onclick = () => panel.close();
  const confirmar = el("confirmar-vaciado");
  el("vaciar-canasta").onclick = () => {
    if (!lineasCanasta.length) return;
    const unidades = totalUnidades();
    const detalle = unidades === 1 ? "Se quitará 1 unidad" : "Se quitarán " + unidades + " unidades";
    el("mensaje-vaciado").textContent = detalle + " de tu lista. Tus favoritos se conservarán.";
    confirmar.showModal();
  };
  el("cancelar-vaciado").onclick = () => confirmar.close();
  el("aceptar-vaciado").onclick = () => {
    confirmar.close();
    lineasCanasta = [];
    guardarCanasta("Vaciaste tu lista.");
    el("cerrar-canasta").focus();
  };
  panel.addEventListener("click", evento => {
    if (evento.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (evento.clientX < rect.left || evento.clientX >= rect.right ||
        evento.clientY < rect.top || evento.clientY >= rect.bottom) panel.close();
  });
  for (const {ofertas} of filas) {
    registrar(ofertas);
  }
  dibujarCanasta();
}

function guardarCanasta(mensaje) {
  persistirListas();
  el("aviso-canasta").textContent = mensaje;
  dibujarCanasta();
}

// El producto puede tener distintos identificadores según la tienda elegida.
function lineaProducto(id) {
  const grupo = ofertasPorId.get(id);
  return lineasCanasta.find(l => l.id === id || (grupo && ofertasPorId.get(l.id) === grupo));
}

function cambiarCantidad(producto, cambio) {
  const linea = lineaProducto(producto.id);
  const cantidad = (linea?.cantidad ?? 0) + cambio;
  if (cantidad < 0 || !Number.isSafeInteger(cantidad)) return;
  if (!cantidad) lineasCanasta = lineasCanasta.filter(l => l !== linea);
  else if (linea) linea.cantidad = cantidad;
  else lineasCanasta.push({id: producto.id, nombre: producto.nombre, cantidad});
  guardarCanasta(cantidad ? producto.nombre + " · " + listaActiva.nombre + " · " + cantidad : "Se quitó " + producto.nombre + ".");
}

function actualizarControl(control) {
  const {producto, nombre} = control.dataset;
  const cantidad = lineaProducto(producto)?.cantidad ?? 0;
  const [menos, valor, mas] = control.children;
  menos.hidden = valor.hidden = cantidad === 0;
  menos.setAttribute("aria-label", (cantidad === 1 ? "Quitar de la lista: " : "Restar una unidad: ") + nombre);
  if (valor instanceof HTMLInputElement) valor.value = String(cantidad);
  else valor.textContent = String(cantidad);
  mas.textContent = cantidad ? "+" : "+ Agregar";
  mas.disabled = cantidad === Number.MAX_SAFE_INTEGER;
  mas.setAttribute("aria-label", (cantidad ? "Sumar una unidad: " : "Agregar a mi lista: ") + nombre);
}

function totalUnidades() {
  return lineasCanasta.reduce((suma, l) => suma + l.cantidad, 0);
}

function dibujarCanasta() {
  const lista = el("lineas-canasta");
  // Mantener el foco y el clic en curso cuando se edita el campo y se pulsa + o −.
  if (!el("canasta").open || lista.childElementCount !== lineasCanasta.length) {
    dibujarLineas(lista);
  }
  document.querySelectorAll(".control-cantidad").forEach(actualizarControl);
  const unidades = totalUnidades();
  el("acciones-canasta").hidden = !unidades;
  el("resumen-unidades").textContent = unidades === 1 ? "1 unidad" : unidades + " unidades";
  el("cantidad-canasta").textContent = unidades;
  el("unidades").hidden = !unidades;
  el("unidades").textContent = unidades;
  dibujarTotales();
  pintarComparacion();
}

function dibujarLineas(lista) {
  const activa = document.activeElement?.closest("#lineas-canasta li");
  const indice = activa ? Array.from(lista.children).indexOf(activa) : -1;
  lista.replaceChildren();
  for (const linea of lineasCanasta) {
    const item = nodo("li"), quitar = nodo("button", "Quitar");
    const cantidad = controlCantidad(linea, true);
    quitar.className = "quitar-linea";
    quitar.setAttribute("aria-label", "Quitar " + linea.nombre);
    quitar.onclick = () => {
      lineasCanasta = lineasCanasta.filter(l => l !== linea);
      guardarCanasta("Se quitó " + linea.nombre + ".");
    };
    const producto = nodo("div");
    producto.className = "producto-canasta";
    const ofertas = ofertasPorId.get(linea.id) ?? [];
    const imagen = ofertas.find(p => p?.id === linea.id)?.imagen || ofertas.find(p => p?.imagen)?.imagen;
    if (imagen) {
      const foto = nodo("img");
      foto.alt = "";
      foto.loading = "lazy";
      foto.onerror = () => foto.remove();
      foto.src = imagen;
      producto.append(foto);
    }
    const nombre = nodo("span", linea.nombre), aviso = nodo("small");
    aviso.className = "precio-ayer";
    aviso.hidden = true;
    nombre.append(aviso);
    producto.append(nombre);
    item.append(producto, cantidad, quitar);
    lista.append(item);
  }
  if (indice >= 0) {
    const siguiente = lista.children[Math.min(indice, lista.childElementCount - 1)];
    (siguiente?.querySelector("input") ?? el("cerrar-canasta")).focus();
  }
}

// Cada producto usa los precios de hoy. Solo si ninguna tienda lo tiene hoy
// se recurre a los de ayer, y nunca a lecturas más antiguas. Así las tiendas
// siempre se comparan con precios del mismo día para un mismo producto.
function costosVigentes(ofertas, canales, cantidad) {
  const conEdad = edad => canales.filter(({i}) => {
    const p = ofertas[i];
    return publicadoConPrecio(p) && p.precio > 0 && (p.antiguedad ?? 0) === edad;
  });
  const hoy = conEdad(0), usados = hoy.length ? hoy : conEdad(1);
  const costos = ofertas.map(() => null);
  for (const {i} of usados) costos[i] = ofertas[i].precio * cantidad;
  return {costos, ayer: !hoy.length && usados.length > 0};
}

function marcarPreciosDeAyer(lineas) {
  const filas = el("lineas-canasta").children;
  lineas.forEach((linea, j) => {
    const aviso = filas[j]?.querySelector(".precio-ayer");
    if (!aviso) return;
    aviso.hidden = !linea.ayer;
    aviso.textContent = linea.ayer ? avisoLinea() : "";
  });
}

const textoAyer = n => window.copiaLocal
  ? n + (n === 1 ? " precio anterior" : " precios anteriores") + " a la copia"
  : n + (n === 1 ? " precio" : " precios") + " de ayer";

const avisoLinea = () => window.copiaLocal ? "Precio anterior a la copia" : "Precio de ayer";

function dibujarTotales() {
  limpiarAlternativas();
  const resumen = el("totales-canasta");
  resumen.replaceChildren();
  el("plan-canasta").hidden = !lineasCanasta.length;
  el("titulo-totales").hidden = !lineasCanasta.length;
  if (!lineasCanasta.length) {
    escaparate.resumir(null);
    actualizarPresupuesto(null);
    resumen.append(nodo("p", "Agrega productos desde el catálogo para comparar tu lista."));
    return;
  }
  const activos = new Set([...el("tiendas").querySelectorAll("input")].map(c=>c.value));
  const canales = tiendas.map((tienda,i)=>({tienda, i, web:origenes[i].endsWith("-web")}))
    .filter(c => activos.has(origenes[c.i]));
  const lineas = lineasCanasta.map(linea=>{
    const ofertas = ofertasPorId.get(linea.id) ?? [];
    const completas = tiendas.map((_,i) => ofertas[i] ?? null);
    return {...linea, ...costosVigentes(completas, canales, linea.cantidad), ofertas};
  });
  marcarPreciosDeAyer(lineas);
  // Comprobar el límite antes de sumar o comparar precios en pesos enteros.
  const maximo = lineas.reduce((s,l)=>s + Math.max(0,...l.costos.filter(v=>v!=null)),0);
  if (!Number.isSafeInteger(maximo)) {
    el("plan-canasta").hidden = el("titulo-totales").hidden = true;
    actualizarPresupuesto(null);
    escaparate.resumir(null);
    resumen.append(nodo("p","Revisa las cantidades. El total supera el límite de cálculo."));
    return;
  }
  dibujarPlan(lineas, canales);
  const visibles = canales.map(({tienda,i,web})=>{
    const faltantes = lineas.filter(l => l.costos[i] == null).map(l => l.nombre);
    const total = lineas.reduce((s,l)=>s + (l.costos[i] ?? 0),0);
    const deAyer = lineas.filter(l => l.ayer && l.costos[i] != null).length;
    return {tienda, total, faltantes, web, deAyer};
  });
  const completos = visibles.filter(r => !r.faltantes.length);
  const minimo = Math.min(...completos.map(r => r.total));
  for (const {tienda,total,faltantes,deAyer} of visibles) {
    const seccion = nodo("section");
    seccion.append(nodo("h3", tienda));
    const cubiertos = lineasCanasta.length - faltantes.length;
    seccion.append(nodo("b", faltantes.length ? "Subtotal (" + cubiertos + " de " + lineasCanasta.length + ") · " + moneda.format(total) : "Gasto estimado · " + moneda.format(total)));
    if (faltantes.length) {
      const detalle = nodo("details");
      detalle.append(nodo("summary", "Ver faltantes (" + faltantes.length + ")"), nodo("p", faltantes.join(" · ")));
      seccion.append(detalle);
    } else if (completos.length > 1 && total === minimo) {
      seccion.className = "mejor-total";
      seccion.append(nodo("small", "Menor gasto estimado"));
    }
    if (deAyer) seccion.append(nodo("small", "Incluye " + textoAyer(deAyer)));
    resumen.append(seccion);
  }
}

// Cada columna representa un supermercado.
// Cada combinación incluye al menos un supermercado.
function planificarCompra(lineas, canales, limite) {
  const faltantes = lineas.filter(l => !canales.some(c => l.costos[c.i] != null));
  if (!lineas.length || faltantes.length) return {faltantes};
  let mejor = null, individual = null;
  const ordenados = [...canales].sort((a,b) => Number(a.web) - Number(b.web));
  function evaluar(grupo) {
    let total = 0;
    const compras = new Map();
    for (const linea of lineas) {
      let costo = Infinity, elegido;
      for (const canal of grupo) {
        const valor = linea.costos[canal.i];
        if (valor != null && valor < costo) {
          costo = valor;
          elegido = canal;
        }
      }
      if (!elegido || !Number.isSafeInteger(total + costo)) return;
      total += costo;
      if (!compras.has(elegido)) compras.set(elegido, {...elegido, subtotal:0, productos:[]});
      const compra = compras.get(elegido);
      compra.subtotal += costo;
      compra.productos.push({id:linea.id,nombre:linea.nombre, cantidad:linea.cantidad, costo, ayer:!!linea.ayer});
    }
    const tiendas = [...compras.values()];
    const webs = tiendas.filter(t => t.web).length;
    if (grupo.length === 1 && (!individual || total < individual.total)) {
      individual = {total, tienda:grupo[0].tienda};
    }
    if (!mejor || total < mejor.total || (total === mejor.total &&
        (tiendas.length < mejor.tiendas.length || (tiendas.length === mejor.tiendas.length && webs < mejor.webs)))) {
      mejor = {total, tiendas, webs};
    }
  }
  function combinar(grupo, desde) {
    if (grupo.length) evaluar(grupo);
    if (grupo.length >= limite) return;
    for (let i = desde; i < ordenados.length; i++) combinar([...grupo, ordenados[i]], i+1);
  }
  combinar([], 0);
  return {mejor, individual, faltantes};
}

function textoAlcance(lineas) {
  const n = lineas.filter(l => l.ayer).length;
  if (window.copiaLocal) return "Estimación con la copia del " + window.copiaLocal + "." +
    (n ? " Incluye " + textoAyer(n) + "." : "") + " Confirma los precios en tienda.";
  if (!n) return "Solo sumamos precios web de hoy.";
  if (n === lineas.length) return "Estimación con precios web de ayer. Confirma los valores en la tienda.";
  return "Precios web de hoy. Incluye " + textoAyer(n) + ", porque ninguna tienda " +
    (n === 1 ? "lo" : "los") + " ha publicado hoy. Confirma " + (n === 1 ? "ese valor" : "esos valores") + " en la tienda.";
}

function dibujarPlan(lineas, canales) {
  const salida = el("resultado-plan");
  const abierto = salida.querySelector("details")?.open;
  salida.replaceChildren();
  el("alcance-plan").textContent = textoAlcance(lineas);
  const limite = el("plan-limite").value === "todas" ? canales.length : 2;
  const {mejor, individual, faltantes} = planificarCompra(lineas, canales, limite);
  actualizarPresupuesto(mejor);
  const deAyer = lineas.filter(l => l.ayer).length;
  escaparate.resumir(mejor,individual,deAyer);
  if(deAyer<lineas.length)void sugerirMarcas(lineas,canales,limite,mejor);
  if (!mejor) {
    if (faltantes.length) {
      salida.append(nodo("b", "Faltan precios para completar tu compra"));
      salida.append(nodo("p", faltantes.map(l => l.nombre).join(" · ")));
    } else {
      salida.append(nodo("p", "Ningún par cubre toda la lista. Prueba «Sin límite» para combinar más tiendas."));
    }
    return;
  }
  const n = mejor.tiendas.length;
  const cabecera = nodo("div");
  cabecera.className = "total-plan";
  cabecera.append(nodo("span", n === 1 ? "En una tienda" : "En " + n + " tiendas"), nodo("strong", moneda.format(mejor.total)));
  salida.append(cabecera);
  if (individual && individual.total > mejor.total) {
    salida.append(nodo("b", "Ahorras " + moneda.format(individual.total - mejor.total) + " frente a " + individual.tienda));
    salida.append(nodo("small", "Menor gasto en una sola tienda · " + moneda.format(individual.total)));
  } else if (individual) {
    salida.append(nodo("b", individual.tienda + " cubre tu lista al menor precio."));
  } else {
    salida.append(nodo("small", "Ninguna tienda tiene precios para toda la lista por sí sola."));
  }
  const detalle = nodo("details");
  detalle.open = !!abierto;
  detalle.append(nodo("summary", "Qué comprar en cada tienda"));
  for (const compra of mejor.tiendas) {
    const titulo = nodo("div");
    titulo.append(nodo("b", compra.tienda), nodo("b", moneda.format(compra.subtotal)));
    detalle.append(titulo);
    for (const producto of compra.productos) {
      const fila = nodo("div");
      fila.append(nodo("span", producto.cantidad + " × " + producto.nombre + (producto.ayer ? " · " + avisoLinea() : "")), nodo("span", moneda.format(producto.costo)));
      detalle.append(fila);
    }
  }
  salida.append(detalle);
  salida.append(nodo("small", "Sin traslado ni despacho."));
}

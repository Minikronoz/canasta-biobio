const claveCanasta = "canasta-biobio.lista.v1";
const ofertasPorId = new Map();
let lineasCanasta = [];

function iniciarCanasta(filas) {
  iniciarLista();
  const panel = el("canasta");
  const limite = el("plan-limite"), local = el("plan-local");
  try {
    limite.value = sessionStorage.getItem("canasta.limite") === "todas" ? "todas" : "2";
    local.checked = sessionStorage.getItem("canasta.local") === "si";
  } catch { /* Las preferencias son opcionales. */ }
  limite.onchange = local.onchange = () => {
    try {
      sessionStorage.setItem("canasta.limite", limite.value);
      sessionStorage.setItem("canasta.local", local.checked ? "si" : "no");
    } catch { /* Mantener los controles operativos sin almacenamiento. */ }
    dibujarTotales();
  };
  const abrir = el("abrir-canasta");
  el("cesta-movil").disabled = false;
  el("cesta-movil").onclick = () => panel.showModal();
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
    for (const producto of ofertas.filter(Boolean)) ofertasPorId.set(producto.id, ofertas);
  }
  try {
    const guardadas = JSON.parse(localStorage.getItem(claveCanasta) ?? "[]");
    if (Array.isArray(guardadas)) {
      lineasCanasta = guardadas.filter(l => l && typeof l.id === "string" && typeof l.nombre === "string"
        && Number.isSafeInteger(l.cantidad) && l.cantidad > 0);
    }
  } catch {
    el("aviso-canasta").textContent = "No se pudo leer la lista guardada.";
  }
  dibujarCanasta();
}

function guardarCanasta(mensaje) {
  try {
    localStorage.setItem(claveCanasta, JSON.stringify(lineasCanasta));
  } catch {
    mensaje += " La lista solo estará disponible en esta pestaña.";
  }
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
  guardarCanasta(cantidad ? producto.nombre + " · En la lista · " + cantidad : "Se quitó " + producto.nombre + ".");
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
    producto.append(nodo("span", linea.nombre));
    item.append(producto, cantidad, quitar);
    lista.append(item);
  }
  if (indice >= 0) {
    const siguiente = lista.children[Math.min(indice, lista.childElementCount - 1)];
    (siguiente?.querySelector("input") ?? el("cerrar-canasta")).focus();
  }
}

function dibujarTotales() {
  const resumen = el("totales-canasta");
  resumen.replaceChildren();
  el("plan-canasta").hidden = !lineasCanasta.length;
  el("titulo-totales").hidden = !lineasCanasta.length;
  if (!lineasCanasta.length) {
    actualizarPresupuesto(null);
    resumen.append(nodo("p", "Agrega productos desde el catálogo para comparar tu lista."));
    return;
  }
  const activos = new Set([...el("tiendas").querySelectorAll("input")].map(c=>c.value));
  const canales = tiendas.map((tienda,i)=>({tienda, i, web:origenes[i].endsWith("-web")}))
    .filter(c => activos.has(origenes[c.i]));
  const lineas = lineasCanasta.map(linea=>{
    const ofertas = ofertasPorId.get(linea.id);
    const costos = tiendas.map((_,i)=>{
      const p = ofertas?.[i];
      if (!disponible(p) || p.precio <= 0) return null;
      return p.precio * linea.cantidad;
    });
    return {...linea, costos};
  });
  // Comprobar el límite antes de sumar o comparar precios en pesos enteros.
  const maximo = lineas.reduce((s,l)=>s + Math.max(0,...l.costos.filter(v=>v!=null)),0);
  if (!Number.isSafeInteger(maximo)) {
    el("plan-canasta").hidden = el("titulo-totales").hidden = true;
    actualizarPresupuesto(null);
    resumen.append(nodo("p","Revisa las cantidades. El total supera el límite de cálculo."));
    return;
  }
  dibujarPlan(lineas, canales);
  const visibles = canales.filter(c=>!el("plan-local").checked || !c.web).map(({tienda,i,web})=>{
    const faltantes = lineas.filter(l => l.costos[i] == null).map(l => l.nombre);
    const total = lineas.reduce((s,l)=>s + (l.costos[i] ?? 0),0);
    return {tienda, total, faltantes, web};
  });
  const completos = visibles.filter(r => !r.faltantes.length);
  const minimo = Math.min(...completos.map(r => r.total));
  for (const {tienda,total,faltantes,web} of visibles) {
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
    if (web && cubiertos) seccion.append(nodo("small", "Estimación web · Stock local sin confirmar"));
    resumen.append(seccion);
  }
}

// Cada columna representa una sucursal o un canal web distinto.
// Con los ocho canales actuales hay como máximo 255 combinaciones no vacías.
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
      compra.productos.push({nombre:linea.nombre, cantidad:linea.cantidad, costo});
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

function dibujarPlan(lineas, canales) {
  const salida = el("resultado-plan");
  const abierto = salida.querySelector("details")?.open;
  salida.replaceChildren();
  const soloLocal = el("plan-local").checked;
  el("alcance-plan").textContent = soloLocal
    ? "Solo se comparan las sucursales con retiro. Se excluyen los precios web."
    : "Se comparan todas las tiendas del catálogo. Web y retiro cuentan por separado.";
  const elegibles = canales.filter(c => !soloLocal || !c.web);
  const limite = el("plan-limite").value === "todas" ? elegibles.length : 2;
  const {mejor, individual, faltantes} = planificarCompra(lineas, elegibles, limite);
  actualizarPresupuesto(mejor);
  if (!mejor) {
    if (faltantes.length) {
      salida.append(nodo("b", "Faltan precios para completar tu compra"));
      salida.append(nodo("p", faltantes.map(l => l.nombre).join(" · ")));
      if (soloLocal) salida.append(nodo("small", "Desmarca «Solo retiro local» para incluir precios web."));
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
      fila.append(nodo("span", producto.cantidad + " × " + producto.nombre), nodo("span", moneda.format(producto.costo)));
      detalle.append(fila);
    }
  }
  salida.append(detalle);
  salida.append(nodo("small", "Sin traslado ni despacho." + (mejor.webs ? " Precios web con stock local sin confirmar." : "")));
}

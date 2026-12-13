const claveCanasta = "canasta-biobio.lista.v1";
const ofertasPorId = new Map();
let lineasCanasta = [];

function iniciarCanasta(filas) {
  const panel = el("canasta");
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
    el("mensaje-vaciado").textContent = detalle + " de tu canasta. Tus favoritos se conservarán.";
    confirmar.showModal();
  };
  el("cancelar-vaciado").onclick = () => confirmar.close();
  el("aceptar-vaciado").onclick = () => {
    confirmar.close();
    lineasCanasta = [];
    guardarCanasta("Vaciaste tu canasta.");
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
  guardarCanasta(cantidad ? producto.nombre + " · En canasta: " + cantidad : "Se quitó " + producto.nombre + ".");
}

function actualizarControl(control) {
  const {producto, nombre} = control.dataset;
  const cantidad = lineaProducto(producto)?.cantidad ?? 0;
  const [menos, valor, mas] = control.children;
  menos.hidden = valor.hidden = cantidad === 0;
  menos.setAttribute("aria-label", (cantidad === 1 ? "Quitar de la canasta: " : "Restar una unidad: ") + nombre);
  if (valor instanceof HTMLInputElement) valor.value = String(cantidad);
  else valor.textContent = String(cantidad);
  mas.textContent = cantidad ? "+" : "+ Agregar";
  mas.disabled = cantidad === Number.MAX_SAFE_INTEGER;
  mas.setAttribute("aria-label", (cantidad ? "Sumar una unidad: " : "Agregar a mi canasta: ") + nombre);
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
  el("titulo-totales").hidden = !lineasCanasta.length;
  if (!lineasCanasta.length) {
    resumen.append(nodo("p", "Agrega productos desde el catálogo para comparar tu lista."));
    return;
  }
  const resultados = tiendas.map((tienda, i) => {
    let total = 0;
    const faltantes = [];
    for (const linea of lineasCanasta) {
      const oferta = ofertasPorId.get(linea.id)?.[i];
      if (disponible(oferta)) total += oferta.precio * linea.cantidad;
      else faltantes.push(linea.nombre);
    }
    return {tienda, total, faltantes, web: origenes[i].endsWith("-web")};
  });
  const visibles = resultados.filter((_,i)=>[...el("tiendas").querySelectorAll("input")].some(c=>c.value===origenes[i]));
  const completos = visibles.filter(r => !r.faltantes.length);
  const minimo = Math.min(...completos.map(r => r.total));
  for (const {tienda,total,faltantes,web} of visibles) {
    const seccion = nodo("section");
    seccion.append(nodo("h3", tienda));
    const cubiertos = lineasCanasta.length - faltantes.length;
    seccion.append(nodo("b", faltantes.length ? "Subtotal (" + cubiertos + " de " + lineasCanasta.length + ") · " + moneda.format(total) : "Total · " + moneda.format(total)));
    if (faltantes.length) {
      const detalle = nodo("details");
      detalle.append(nodo("summary", "Ver faltantes (" + faltantes.length + ")"), nodo("p", faltantes.join(" · ")));
      seccion.append(detalle);
    } else if (completos.length > 1 && total === minimo) {
      seccion.className = "mejor-total";
      seccion.append(nodo("small", "Menor total completo"));
    }
    if (web && cubiertos) seccion.append(nodo("small", "Estimación web · Stock local sin confirmar"));
    resumen.append(seccion);
  }
}

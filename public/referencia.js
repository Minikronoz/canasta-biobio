const el = id => document.getElementById(id);
const pesos = new Intl.NumberFormat("es-CL", {style:"currency", currency:"CLP"});
const fecha = dia => dia.split("-").reverse().join("/");
function nodo(tag, texto) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  return elemento;
}
function calcularDia(tienda, dia, cantidad) {
  const precios = Array(cantidad).fill(null);
  for (const registro of tienda.precios) {
    if (registro.dia === dia) precios[registro.item] = registro.precio;
  }
  const validos = precios.filter(p => Number.isFinite(p) && p > 0);
  return { precios, cubiertos: validos.length, total: validos.length === cantidad ? validos.reduce((a,b) => a+b,0) : null };
}
async function iniciar() {
  const respuesta = await fetch("/api/referencia");
  if (!respuesta.ok) throw new Error();
  const {basicos, fechas, tiendas} = await respuesta.json();
  if (!fechas.length) {
    el("estado").textContent = "Aún no hay observaciones para estos básicos.";
    return;
  }
  el("dia").replaceChildren(...fechas.map(d => new Option(fecha(d), d)));
  el("tienda").replaceChildren(...tiendas.map((t,i) => new Option(t.nombre, String(i))));
  function actualizarDesde() {
    const anteriores = fechas.filter(d => d < el("dia").value);
    el("desde").replaceChildren(...anteriores.map(d => new Option(fecha(d), d)));
    el("desde").disabled = !anteriores.length;
    if (!anteriores.length) el("desde").add(new Option("Sin fecha anterior", ""));
  }
  function mostrar() {
    const resultados = tiendas.map(t => calcularDia(t, el("dia").value, basicos.length));
    const totales = resultados.map(r => r.total).filter(t => t !== null);
    el("diferencia").textContent = totales.length >= 2 ? "Diferencia entre el mayor y el menor total completo · " + pesos.format(Math.max(...totales)-Math.min(...totales)) : "Se necesitan dos listas completas para comparar totales.";
    el("resultados").replaceChildren(...resultados.map((r,i) => {
      const tarjeta = document.createElement("article");
      tarjeta.append(nodo("h3", tiendas[i].nombre), nodo("b", r.total === null ? "Sin total completo" : pesos.format(r.total)), nodo("small", r.cubiertos+" de "+basicos.length+" precios"));
      return tarjeta;
    }));
    const indice = Number(el("tienda").value);
    const desde = el("desde").value;
    const anterior = calcularDia(tiendas[indice], desde, basicos.length);
    el("col-desde").textContent = desde ? fecha(desde) : "Anterior";
    el("col-hasta").textContent = fecha(el("dia").value);
    const filtro = el("variacion").value;
    const filas = [];
    let comparables = 0;
    basicos.forEach((nombre,i) => {
      const precio = resultados[indice].precios[i];
      const previo = anterior.precios[i];
      const delta = precio !== null && previo !== null ? precio - previo : null;
      if (delta !== null) comparables++;
      const direccion = delta > 0 ? "alza" : delta < 0 ? "baja" : "";
      if (filtro !== "todos" && !(direccion && (filtro === "cambios" || filtro === direccion))) return;
      const fila = document.createElement("tr");
      const producto = tiendas[indice].productos[i];
      const celda = nodo("td","Sin ficha");
      if (producto) {
        const enlace = nodo("a",producto.nombre);
        enlace.href = producto.url;
        enlace.target = "_blank";
        enlace.rel = "noopener";
        celda.replaceChildren(enlace);
      }
      const cambio = nodo("td", "Sin comparación");
      if (delta !== null) {
        cambio.textContent = delta === 0 ? "Sin cambio" : (delta > 0 ? "Subió " : "Bajó ") + pesos.format(Math.abs(delta));
        cambio.className = direccion;
      }
      fila.append(nodo("td",nombre), celda, nodo("td", previo === null ? "Sin precio" : pesos.format(previo)),
        nodo("td", precio === null ? "Sin precio" : pesos.format(precio)), cambio);
      filas.push({ fila, magnitud: delta === null ? -1 : Math.abs(delta) });
    });
    if (el("orden-cambio").value === "magnitud") filas.sort((a, b) => b.magnitud - a.magnitud);
    el("detalle").replaceChildren(...filas.map(item => item.fila));
    const aviso = el("sin-coincidencias");
    aviso.hidden = filas.length > 0;
    aviso.textContent = comparables ? "Ningún producto coincide con esta variación." : "Faltan precios comparables entre las dos fechas para esta tienda.";
  }
  actualizarDesde();
  el("dia").onchange = () => { actualizarDesde(); mostrar(); };
  el("desde").onchange = mostrar;
  el("tienda").onchange = mostrar;
  el("variacion").onchange = mostrar;
  el("orden-cambio").onchange = mostrar;
  mostrar();
  el("estado").hidden = true;
  el("informe").hidden = false;
  const dias = [...fechas].reverse();
  new Chart(el("tendencia"), {type:"line", data:{labels:dias.map(fecha),datasets:tiendas.map((t,i) => ({
    label:t.nombre, data:dias.map(d => calcularDia(t,d,basicos.length).total),
    borderColor:["#14634d","#aa482a","#325d9b","#865798","#876518"][i], spanGaps:false,
  }))},options:{responsive:true,maintainAspectRatio:false,scales:{y:{ticks:{callback:v => pesos.format(v)}}}}});
}
iniciar().catch(() => {
  el("estado").hidden = false;
  el("estado").textContent = "No se pudo cargar el informe. Vuelve a intentar al recargar la página.";
});

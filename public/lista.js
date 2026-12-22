// El límite pertenece al dispositivo. No forma parte de los datos exportados.
const clavePresupuesto = "canasta-biobio.presupuesto.v1";
let planActual = null;

function leerPresupuesto(texto) {
  const limpio = texto.trim().replace(/^\$\s*/, "");
  if (!limpio && !texto.trim()) return null;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(limpio)) return NaN;
  const valor = Number(limpio.replaceAll(".", ""));
  return Number.isSafeInteger(valor) && valor > 0 ? valor : NaN;
}

const contarAyer = tiendas => tiendas.reduce((n,t) => n + t.productos.filter(p => p.ayer).length, 0);

function actualizarPresupuesto(plan) {
  planActual = plan;
  const hayLista = lineasCanasta.length > 0;
  const total = hayLista ? plan?.total : 0;
  const campo = el("presupuesto"), limite = leerPresupuesto(campo.value);
  const saldo = el("saldo-lista"), barra = el("avance-lista");
  const invalido = Number.isNaN(limite);
  el("exportar-lista").hidden = !hayLista;
  el("estado-exportar").textContent = "";
  el("gasto-lista").textContent = total == null ? "Sin estimación" : moneda.format(total);
  const compras = hayLista ? plan?.tiendas ?? [] : [];
  el("tiendas-lista").hidden = !compras.length;
  el("tiendas-lista").replaceChildren(...compras.map(({tienda,subtotal}) => {
    const fila = nodo("li");
    fila.append(nodo("span", tienda), nodo("b", moneda.format(subtotal)));
    return fila;
  }));
  const deAyer = contarAyer(compras);
  el("vigencia-lista").hidden = !deAyer;
  el("vigencia-lista").textContent = deAyer ? "Incluye " + textoAyer(deAyer) : "";
  campo.setAttribute("aria-invalid", String(invalido));
  barra.hidden = !limite || total == null;
  const excedido = !!limite && total > limite;
  el("presupuesto-lista").classList.toggle("excedido", excedido || invalido);
  if (invalido) saldo.textContent = "Ingresa pesos enteros mayores que cero o deja el campo vacío.";
  else if (total == null) saldo.textContent = "No hay una combinación con precio para toda la lista.";
  else if (!limite) saldo.textContent = "Agrega un límite para saber cuánto te queda.";
  else {
    barra.max = limite;
    barra.value = Math.min(total, limite);
    saldo.textContent = excedido ? "Superas el presupuesto por " + moneda.format(total - limite)
      : total === limite ? "Alcanzaste tu presupuesto." : "Te quedan " + moneda.format(limite - total);
  }
}

function datosParaExportar() {
  const fecha = new Intl.DateTimeFormat("es-CL",{timeZone:"America/Santiago",dateStyle:"medium"}).format(new Date());
  const grupos = planActual?.tiendas ?? [{tienda:"Productos", productos:lineasCanasta.map(({nombre,cantidad})=>({nombre,cantidad}))}];
  const deAyer = contarAyer(planActual?.tiendas ?? []);
  return {nombre:listaActiva.nombre,fecha, grupos, total:planActual?.total,
    nota:"Precios referenciales en CLP. Sin traslado ni despacho." +
      (deAyer ? " Incluye " + textoAyer(deAyer) + "." : "") +
      (planActual?.webs ? " Los precios web no confirman stock local." : "")};
}

function textoParaCompartir({nombre="Mi lista de compras",fecha,grupos,total,nota}) {
  const partes = [nombre+" · Canasta Biobío", fecha];
  for (const grupo of grupos) {
    partes.push("", grupo.tienda + (grupo.subtotal == null ? "" : " · " + moneda.format(grupo.subtotal)));
    for (const p of grupo.productos) {
      partes.push("• " + p.cantidad + " × " + p.nombre + (p.costo == null ? "" : " · " + moneda.format(p.costo)));
    }
  }
  partes.push("", total == null ? "Sin estimación completa." : "Gasto estimado · " + moneda.format(total), nota);
  return partes.join("\n");
}

function iniciarLista() {
  const campo = el("presupuesto");
  campo.oninput = () => {
    actualizarPresupuesto(planActual);
    const valor = leerPresupuesto(campo.value);
    if (Number.isNaN(valor)) return;
    listaActiva.presupuesto=valor;
    persistirListas();
  };
  campo.onfocus = () => {
    if (leerPresupuesto(campo.value)) campo.value = campo.value.replaceAll(".","");
    campo.select();
  };
  campo.onblur = () => {
    const valor = leerPresupuesto(campo.value);
    if (valor) campo.value = valor.toLocaleString("es-CL");
  };

  const dialogo = el("compartir-lista"), vista = el("mensaje-lista"), enlace = el("enlace-whatsapp");
  el("whatsapp-lista").onclick = () => {
    if (!lineasCanasta.length) return;
    vista.value = textoParaCompartir(datosParaExportar());
    const destino = "https://wa.me/?text=" + encodeURIComponent(vista.value);
    const larga = destino.length > 2000;
    el("estado-compartir").textContent = larga ? "Lista extensa. Copia el mensaje y pégalo en WhatsApp." : "";
    enlace.href = larga ? "https://web.whatsapp.com/" : destino;
    enlace.hidden = larga;
    dialogo.showModal();
  };
  el("cerrar-compartir").onclick = () => dialogo.close();
  dialogo.onclose = () => { enlace.removeAttribute("href"); vista.value = ""; };
  el("copiar-lista").onclick = async () => {
    try {
      await navigator.clipboard.writeText(vista.value);
      el("estado-compartir").textContent = "Lista copiada.";
    } catch {
      vista.focus();
      vista.select();
      el("estado-compartir").textContent = "Copia el texto seleccionado desde tu dispositivo.";
    }
  };
  const pdf = el("pdf-lista");
  pdf.onclick = async () => {
    if (!lineasCanasta.length) return;
    const datos = datosParaExportar();
    pdf.disabled = true;
    el("estado-exportar").textContent = "Preparando PDF…";
    try {
      const {crearPDF} = await import("./lista-pdf.js");
      const documento = await crearPDF(datos);
      const url = URL.createObjectURL(new Blob([documento],{type:"application/pdf"}));
      const descarga = document.createElement("a");
      descarga.href = url;
      descarga.download = "lista-canasta-biobio.pdf";
      descarga.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      el("estado-exportar").textContent = "PDF listo.";
    } catch {
      el("estado-exportar").textContent = "No se pudo preparar el PDF. Vuelve a intentarlo.";
    } finally { pdf.disabled = false; }
  };
}

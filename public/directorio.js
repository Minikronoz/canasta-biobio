async function mostrarFecha(estado) {
  try {
    const respuesta = await fetch("/api/" + estado.dataset.actualizacion + "/actualizacion");
    if (!respuesta.ok) throw new Error();
    const { observadoEn } = await respuesta.json();
    estado.textContent = observadoEn ? "Última observación: " + new Intl.DateTimeFormat("es-CL", {
      dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago"
    }).format(new Date(observadoEn)) : "Sin observaciones registradas.";
  } catch {
    estado.textContent = "Fecha de actualización no disponible.";
  }
}
document.querySelectorAll("[data-actualizacion]").forEach(mostrarFecha);

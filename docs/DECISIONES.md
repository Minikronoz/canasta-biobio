# Decisiones de producto y datos

**Ámbito.** El proyecto nació como comparador del Biobío. Hoy compara precios web de Jumbo, Santa Isabel, Unimarc, aCuenta y Alvi en CLP. Retiro histórico y precios web se mantienen separados. Líder y Tottus permanecen experimentales. No inferir disponibilidad por comuna.

**Vigencia.** Usar America/Santiago. Identificar cada ficha por cadena y URL y cada observación por producto, alcance, sucursal y día. La lectura de tarde puede actualizar la de mañana. Identificar ayer y fechas anteriores en pantalla. Agotado o desconocido nunca vale $0. En un informe por fecha no completar huecos con otros días. En Mis listas, usar el precio de ayer de un producto solo si ninguna tienda lo tiene hoy, e indicarlo en la línea, el total y lo que se comparte. Nunca usar lecturas más antiguas. Decisión del propietario del 22 de diciembre de 2026.

**Comparación.** Unificar únicamente con marca, contenido, unidades, envase y variedad compatibles. Distinguir retornables, sin azúcar, Light, sabor, graduación, reserva y multipacks. Una etiqueta ambigua o un tamaño contradictorio requiere revisión. Conservar enlaces, IDs, historial y favoritos. La agrupación visual no borra documentos. Alternativas de otra marca son sugerencias separadas.

**Marcas.** Cada marca se muestra con una sola escritura. Se ignoran mayúsculas, tildes, espacios y signos, y se corrigen variantes publicadas como marca («coca cola zero») con la lista revisada de `src/marcas.ts`. Atlas conserva el texto de la tienda. Las líneas propias (Nivea Men, Iansa Agro) y las marcas parecidas (Barcel y Barceló) siguen separadas. Dos ofertas con precios a cinco veces o más de distancia no se unen: suele ser un pack rotulado como unidad.

**Ahorro.** Mostrar precio por kg, litro o unidad cuando la medida sea inequívoca. Diferenciar brecha entre tiendas del mismo día y rebaja histórica en una tienda. Una lista incompleta muestra subtotal y faltantes. Alvi separa tramos por volumen del precio regular. El informe exige los 15 básicos para un total completo.

**Celular.** La copia local se intenta renovar tras 12 horas al usar el sitio. Se conserva la última copia válida ante fallos y se limita el reintento automático durante 10 minutos. Mostrar su fecha y respetar ahorro de datos y desactivación. No asumir que una pestaña nueva implica una descarga nueva.

**Prioridad de búsqueda.** Esperar 8 s de reposo sin consultas activas, o 15 s si el navegador no informa la conexión. Aplazar el guardado automático en 3G o inferior, con ahorro de datos, menos de 1,5 Mbps estimados o latencia de al menos 350 ms. Al escribir se interrumpe la transferencia automática compartida y se espera al menos un minuto en la pestaña que la inició antes de reintentar desde cero. No registrar esa interrupción como fallo ni cancelar una copia solicitada manualmente. Probar con `node pruebas/prioridad-movil.mjs` y `node pruebas/sin-red.mjs` contra el servidor local.

**Referencia de validación.** El PR 55, integrado en `1d33d19`, se comprobó el 21 de diciembre de 2026 sobre 41.058 tarjetas. Hubo 9.314 con precios del día en dos o más cadenas, 1.191 en tres o más y 82 en cinco. Son medidas históricas, no umbrales fijos. Los datos de pruebas EAN están descritos en [tareas](TAREAS.md).

# Guía técnica de Canasta Biobío

[Inicio del proyecto](../README.md) · [Tareas](TAREAS.md) · [Revisión](REVISIONES.md)

## Del supermercado a la pantalla

| Etapa | Archivos y comportamiento |
| --- | --- |
| Agenda | `.github/workflows/precios.yml`, `src/turnos.ts`, `src/planificar.ts`. Dos turnos web a las 09:07 y 17:07 de Santiago. Respaldos a las 09:46, 11:16, 17:46 y 19:16. GitHub puede retrasarlos. |
| Captura | Jumbo y Santa Isabel usan `src/importar-despensa.ts`, Unimarc `src/importar-unimarc.ts`, aCuenta `src/importar-web.ts`, Alvi `src/importar-alvi.ts`. El plan suma 120 rutas. Las categorías oficiales pueden superponerse. |
| Validación | `src/paginacion.ts`, `src/calidad.ts`, `src/guardar-despensa.ts` y `src/dia.ts`. Distinguir ficha, oferta disponible, histórico y confirmación de turno. Consultar las marcas en cargas_verificadas cuando se auditen ejecuciones programadas. |
| Lectura | Render ejecuta Express en `src/server.ts`. Prepara el catálogo en memoria. `src/catalogo.ts` agrupa y filtra antes de paginar. `src/busqueda.ts` normaliza búsquedas y `src/emparejar.ts` identifica equivalencias. |
| Revisión | `src/duplicados.ts` gestiona propuestas dentro de una cadena. El panel del propietario permite aprobar, rechazar o devolver a pendientes. La consulta pública conserva los identificadores originales. |
| Botillerías | `.github/workflows/botillerias.yml`, `src/importar-bar.mjs`, `src/guardar-bar.ts`, colección bar_diario. Mi Bar reúne El Surfista, Kamadi y Líquidos. Verificar la sucursal de retiro Rengo, Concepción, antes de atribuir stock local a Líquidos. |

## Mapa de la interfaz

- `public/index.html`, `interfaz.js`, `catalogo.css`, `interfaz.css` y `escaparate.js` en public controlan búsqueda, portada, filtros, destacados y navegación.
- `public/comparar.js`, `public/historial.js` y `src/detector.ts` cubren detalle, historial y contexto de precio. Probar el enlace de la tienda y la fecha de cada precio.
- `public/canasta.js`, `public/mis-listas.js`, `public/lista.js`, `public/alternativas.js` y `public/lista-pdf.js` manejan listas, cantidades, sustitutos y exportación. Probar que las acciones coincidan en portada, catálogo y detalle.
- Rutas especializadas en `/ranking.html`, `/referencia.html?canasta=universal`, `/mayorista`, `/sucursales.html` y `/bar`. La navegación de alcohol va separada de la canasta familiar.
- `public/conexion.js` coordina la copia. `public/sw.js` guarda recursos y comparte la descarga de `/api/descarga` entre páginas. `public/motor-local.js` usa los módulos del catálogo para consultar la copia comprimida. Revisar recursos precargados y versión del caché al cambiar archivos. Las páginas sin soporte pueden mostrar ayuda.

## Verificación reproducible

Desde la raíz, `npm test` compila y ejecuta la suite de catálogo sin credenciales. `node --import tsx pruebas/cobertura.mjs` compara la copia pública con el agrupador local. Para repetir sobre datos idénticos, pasar como argumento una copia gzip ya guardada fuera del repositorio. Este último ensayo comprueba los identificadores, marcas, formatos y cobertura de la instantánea. No acredita la ejecución de un turno.

Para probar la PWA contra un servidor de prueba ya preparado se usa `node pruebas/sin-red.mjs http://127.0.0.1:3000`. Requiere Chrome y un catálogo con datos. Cambiar el puerto si corresponde. Una copia limpia sin base no incluye precios. Para la auditoría inicial usar [la web pública](https://canasta-biobio.onrender.com/) en modo consulta.

`/api/estado` comprueba disponibilidad y `/api/estado/precios` indica vigencia general. Para afirmar que un turno se completó revisar además sus trabajos, rutas y registros. Contar por día local y comparar por tienda. Un respaldo que no necesitó importar puede quedar verde.

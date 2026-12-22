# Trabajo compartido

Punto de partida del código publicado en el PR 55. Consultar el historial antes de tomar una tarea. No hay asignación automática de sesiones ni mensajes entre aplicaciones.

| ID | Responsable inicial | Estado | Entrega |
| --- | --- | --- | --- |
| UX-01 | Claude | Informe entregado | [Informe](UX-01.md). Hallazgos 1 y 4 implementados en `claude/base-y-lista`. Hallazgo 2 en la rama local `mejora/prioridad-busquedas`. Pendientes 3 y 5 |
| EAN-01 | Codex | Prototipo local | Medir cobertura y conflictos antes de conectar Atlas |
| SEG-01 | Claude | Corregido en `claude/base-y-lista` | `parse5` 8.1.1 mediante `overrides`. Retirarlo cuando cheerio lo incluya |
| QA-01 | Codex y propietario | Espera UX-01 | Revisar hallazgos, seleccionar mejoras y acordar alcance |

## UX-01 · primera tarea de Claude

Con la web pública y datos de prueba en un perfil limpio, evaluar móvil de 390 × 844 y escritorio de 1366 × 850. Registrar plataforma y ancho reales. Si solo hay revisión de código indicarlo. Priorizar los cinco problemas que más dificulten decidir dónde comprar.

1. Buscar «Arr», elegir arroz y combinar marca, tienda, formato, orden y categoría. Borrar filtros y comprobar que se recuperen los resultados.
2. Buscar Coca-Cola 3 L. Distinguir Original, Zero, Light y retornable. Revisar fechas, precio por litro, historial y enlaces. Contrastar el precio visible con el detalle.
3. Agregar desde portada y Ver más, cambiar cantidades, marcar favorito, alternar dos listas, cancelar el vaciado y revisar faltantes y alternativas. No usar listas personales.
4. Revisar navegación por teclado, foco en diálogos, contraste, tamaños táctiles y desplazamiento horizontal. Incluir informe, ranking, mayorista y separación de Mi Bar.
5. Medir tiempo hasta ver productos útiles, con caché vacía y caliente. Navegar entre páginas durante la descarga. Tras guardar, probar sin conexión. Registrar solicitudes a /api/descarga y distinguir tiempo de servidor de tiempo de interfaz.

Entregar evidencia y propuestas siguiendo [REVISIONES](REVISIONES.md). La tarea inicial solo abarca auditoría. Mantener cambios visuales para una etapa posterior.

## EAN-01 · piloto reservado a Codex

En la carpeta original hay dos archivos locales todavía sin incorporar al historial, `src/ean.ts` y `pruebas/ean.test.mjs`. No se espera encontrarlos en la copia de Claude. El piloto no está activo en producción. Su prueba específica es `node --import tsx --test pruebas/ean.test.mjs`.

En 25 fichas de cinco cadenas coincidieron mantequilla Soprole con sal 250 g y queso Gauda Soprole laminado 250 g. Hubo dos códigos por producto para aceite Chef 1 L, McKay Mini Coco 40 g y Coca-Cola Original 3 L. Volver a comprobar antes de decidir. Validar el dígito de control, la identidad de la ficha y la presentación. No confundir SKU interno con EAN. Si hay discrepancias, revisar sin forzar una unión o separación. Medir coste de red y falsos positivos antes de una carga masiva.

# Canasta Biobío · coordinación local

Comparador web de precios chilenos, sin ventas ni pagos. Priorizar consultas rápidas en celular con señal débil. Responder al propietario en español.

1. Revisar `git status -sb`, `git worktree list` y [tareas](docs/TAREAS.md). Comprobar qué rama contiene el último avance del otro agente antes de editar.
2. Consultar [arquitectura](docs/ARQUITECTURA.md), [decisiones](docs/DECISIONES.md), [seguridad](docs/SEGURIDAD.md) y [README](README.md). Las instrucciones actuales del propietario tienen prioridad sobre este reparto.
3. Codex mantiene importadores, agrupación, API, pruebas y operaciones. Claude comienza con la auditoría de interfaz. Trabajar en ramas y carpetas separadas. Coordinar antes de tocar los mismos archivos.
4. Usar Node 22.18 o posterior de la serie 22. Ejecutar `npm ci` en una copia nueva, `npm test` para compilar y probar sin Atlas y `git diff --check` antes de entregar. No editar dist ni node_modules.
5. Dejar evidencia verificable según [revisiones](docs/REVISIONES.md). El otro agente puede leer un commit local sin cambiar de rama. No dar por hecho que ve archivos sin confirmar ni que recibe mensajes.
6. Mantener las pruebas locales por defecto. Respetar las autorizaciones de cada encargo para publicar, escribir datos o cambiar permisos. Evitar tareas de agentes en segundo plano y consumo recurrente de cuota. Las cargas existentes de GitHub Actions son independientes.

# Cómo entregar y revisar cambios

Las dos carpetas comparten los commits y las ramas locales. Los archivos sin confirmar permanecen en su carpeta. Las conversaciones de Claude y Codex son independientes.

## Entrega de Claude

Guardar el primer informe como `docs/UX-01.md` en la rama `claude/auditoria-movil`. Indicar fecha, rama, commit base, dispositivos y límites. Para cada hallazgo completar lo siguiente.

| Prioridad | Pantalla y archivos | Pasos y datos de prueba | Esperado y observado | Impacto | Propuesta | Prueba de aceptación |
| --- | --- | --- | --- | --- | --- | --- |
| Alta, media o baja | Ruta y componente | Secuencia corta | Evidencia o hipótesis | A quién afecta | Cambio acotado | Cómo confirmar |

Separar fallos de exactitud de los de presentación. Priorizar precios erróneos, pérdida de listas y bloqueos de uso. Anotar pruebas ejecutadas y pendientes. No inventar mediciones ni incluir capturas privadas.

Para una entrega mediante Git, confirmar solo el informe en la rama local asignada y comunicar su hash. Si queda sin confirmar, indicar la ruta para leerlo desde el otro worktree. No hace falta subirlo a GitHub.

## Revisión de Codex

Desde la carpeta original se puede inspeccionar el trabajo confirmado sin cambiar de rama.

```sh
git worktree list
git log -3 --oneline claude/auditoria-movil
git diff HEAD...claude/auditoria-movil --stat
git show claude/auditoria-movil:docs/UX-01.md
```

El último comando requiere que el informe ya esté confirmado. Revisar diferencias con la base compartida, comprobar casos reproducibles y acordar quién modifica cada archivo. Si hay divergencia, integrar explícitamente los cambios acordados antes de seguir. No descartar cambios locales del otro participante.

## Antes de publicar una implementación

Comprobar compilación, pruebas, contraste con el estado anterior, versión móvil y escritorio. Para cambios del catálogo, medir cobertura y estabilidad de IDs. Para cambios de PWA, probar guardado, interrupción y reconexión. Reportar riesgos, versión publicada y forma de revertir. Verificar los controles aplicables de GitHub y la versión servida por Render cuando el propietario encargue la publicación.

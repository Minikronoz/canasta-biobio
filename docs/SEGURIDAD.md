# Límites de trabajo

Consultar [SECURITY.md](../SECURITY.md) y la sección del monitor del [README](../README.md).

- Trabajar con código versionado, datos sintéticos y consultas públicas. Un worktree separa archivos y ramas pero comparte el repositorio Git y los permisos del usuario del sistema. No es una barrera de seguridad.
- Mantener fuera de las copias y documentos los archivos .env, claves, cookies, sesiones, códigos QR, tokens, credenciales y capturas privadas. No imprimir variables de entorno ni incluir datos sensibles en incidencias.
- En producción Render tiene lectura del catálogo en canasta_biobio. La escritura del panel se limita a canasta_revisiones. Las cuentas de importación y desarrollo son independientes. El monitor requiere contraseña y segundo factor. No usarlo para pruebas de interfaz pública.
- Las pruebas locales básicas no necesitan Atlas. Las opciones de guardado, la inicialización de bases, la renovación de acceso y las ejecuciones manuales de importación pueden modificar producción. Revisar destino y alcance autorizado antes de ejecutar.
- No habilitar acceso amplio de red, compartir secretos entre agentes ni eludir bloqueos de tiendas. Mantener los datos de diagnóstico fuera de Git. Para posibles filtraciones avisar al propietario en privado y coordinar revocación y rotación.
- Revisar `git status --short`, `git diff --cached --stat` y el contenido seleccionado antes de confirmar. No incluir cambios ajenos. La publicación en main puede desplegar en Render.

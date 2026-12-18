# Seguridad de Canasta Biobío

## Alcance

El servidor de consultas, la importación de precios y las tareas de CI tienen responsabilidades distintas. La API pública solo ofrece consultas. El navegador guarda favoritos y canasta en almacenamiento local. Al cargar fotos se contacta a los servidores externos que las alojan.

## Operación

- Asignar al servidor público únicamente lectura sobre la base de precios (`canasta_biobio`). Su única escritura es `canasta_revisiones`, donde el propietario aprueba o revierte agrupaciones de duplicados. Separar la cuenta de importación de las credenciales de administración. Revisar permisos efectivos y rotar las claves ante cambios de responsables.
- Mantener las capturas, las claves y los archivos de entorno fuera de Git. Una página HTML guardada puede incluir información personal. Usar sesiones sin iniciar sesión y eliminar las capturas cuando dejen de ser necesarias.
- Revisar dependencias y cambios en los flujos antes de integrar. Las pruebas de aplicación no requieren acceso a Atlas. Las tareas con secretos se limitan a la rama principal y a los pasos que los necesitan.
- Ante un posible incidente, conservar evidencias sin publicar secretos, suspender la tarea afectada, revocar las credenciales comprometidas y validar la recuperación antes de reanudarla.

## Fuentes y análisis del sitio

Los lectores interpretan tarjetas visibles y datos estructurados de páginas de productos. Las comprobaciones locales usan HTML como datos, sin ejecutar sus scripts. Una verificación humana o un listado incompleto no acreditan precio ni disponibilidad. Revisar las condiciones de cada fuente y los permisos de reutilización antes de desplegar nuevas cadenas. No automatizar verificaciones ni reutilizar sesiones personales.

## Verificación

Usar Node.js 22.18 o posterior. Ejecutar `npm ci --ignore-scripts`, `npm test` y `npm audit --audit-level=moderate`. Con una conexión autorizada, `npm run db:auditar` comprueba integridad de registros en modo de lectura.

Estos controles aportan evidencia técnica. La conformidad con [ISO/IEC 27001](https://www.iso.org/standard/27001) exige evaluar el sistema de gestión, incluidos alcance, riesgos, aplicabilidad, revisión y mejora. [ISO/IEC 27002](https://www.iso.org/standard/75652.html) orienta la selección de controles. No se declara certificación.

## Reporte responsable

Comunicar hallazgos al responsable del proyecto por un canal privado. Evitar incluir credenciales, identificadores personales o capturas sensibles en incidencias públicas.

## Límites de la API

Cada instancia cuenta 120 solicitudes por minuto por dirección IP o grupo IPv6. Las rutas de productos completos y referencia comparten además una cuota de 15. La respuesta HTTP 429 indica la espera en Retry-After. El acceso al monitor admite 5 intentos fallidos por dirección (o bloque IPv6) cada 5 minutos, con un tope global de 50, para que nadie pueda bloquear al propietario desde otra conexión. La ruta /api/estado sigue disponible para monitoreo. Los contadores se reinician al reiniciar la instancia. Revisar la configuración de proxy al cambiar de alojamiento y usar un almacén compartido si se escala a varias instancias.

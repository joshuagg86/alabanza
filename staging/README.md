# SELAH Music V18 — integración incremental

La rama no modifica index.html, config.js, ni las reglas existentes. La app actual utiliza Firebase compat (proyecto alabanza-b1d52); SELAH Platform usa otro proyecto y su adaptador V17 recibe un SDK inyectado. No se deben mezclar UIDs, sesiones ni cachés entre proyectos.

El puente music-platform-compat.mjs requiere Firebase App/Auth/Functions compat y MusicPlatform V17 con sus dependencias, una clave pública de prueba y almacenamiento aislado. Se restringe al emulador local (Auth 9099, Functions 5001); no se carga automáticamente. No iniciar el flujo antiguo de Music al probar la nueva sesión. Falta importar los módulos V17 al árbol de la app, comprobar puertos, integrar UI y ejecutar emuladores.

## Revisión UX
- Inicio: próxima asignación y acceso al repertorio.
- Servicios: sustituir progresivamente días fijos (Domingo/Miércoles/Rol en app-mobile-shell.js e index.html) por servicios con fecha y asignaciones; no eliminar la navegación anterior hasta validar migración.
- Biblioteca: búsqueda existente; crear/editar solo para owner/editor según servidor.
- Mantener Pads y Descargas, lector, metrónomo, ensayo y notas.
- Perfil: instrumento arriba; roles determinados por membresía, no por selector de gestión.
- Móvil: navegación inferior; escritorio: explorar lateral. No aprobar diseño definitivo sin revisión del usuario.
- Evitar mezclar catálogo antiguo y nuevo. No migrar usuarios ni datos reales hasta tener plan de identidad, respaldo y pruebas de permisos.

Pendiente: validación en navegador, emuladores, APK y migración. No fusionar ni publicar.

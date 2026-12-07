# SELAH Music 2.0 — plan de implementación
Estado: desarrollo aislado; no desplegar ni migrar producción todavía.

## Contrato de datos
- Iglesia: una suscripción, membresías por UID, propietario, editores y músicos. Superadmin global separado. Invitaciones de un solo uso con caducidad, aceptadas por servidor.
- Instrumentos dinámicos por iglesia; un usuario puede tocar varios. No confundir instrumento con autorización.
- Canción v2: conservar ID histórico; secciones únicas con IDs de línea estables, orden de ocurrencias con ID propio. Una edición se refleja en todas las ocurrencias. Permitir variantes reales y arreglos por instrumento; preferencias y anotaciones privadas por UID, iglesia e instrumento.
- El modelo inicial usa índices de acorde dentro de línea; antes de migrar datos reales sustituir por identificadores de ancla persistentes o reconciliar explícitamente cambios para no desplazar personalizaciones.
- Exportar ChordPro desde el modelo; nunca almacenar HTML ejecutable. Mantener marcadores musicales por ocurrencia y compatibilidad con Proyección.
- Firebase Auth sigue siendo fuente de identidad. Google requiere configuración web y nativa, vincular cuentas existentes. Firestore y Supabase deben comprobar membresía y permisos en servidor; no confiar en la función can() del cliente.

## Secuencia
1. Fundamentos: modelo de canción y autorización; pruebas; reglas multi-iglesia y pruebas de emulador; seguridad de renderizado.
2. Migración: respaldo, ensayo en entorno aislado, detectar etiquetas antiguas y diferencias, preservar IDs, notas, audios, arreglos; comparar resultados y permitir reversión.
3. Sistema visual: logos oficiales pendientes, tokens, modales, navegación responsive, accesibilidad.
4. Autenticación, invitaciones, administración de integrantes e instrumentos.
5. Editor visual: secciones, repeticiones, acordes por sílaba, vistas compacta/completa, arreglos y notas privadas.
6. Importador: conservar Reparar formato; PDF.js con coordenadas y asociación de acordes a líneas, vista previa, corrección visual y detección de repeticiones. OCR como fase separada. Validar con PDFs reales aportados por usuario.
7. Audio, pads, metrónomo, descargas nativas y sincronización offline, pruebas de memoria y precisión musical.
8. Servicios dinámicos, integración con SELAH Proyección, actualizaciones y lanzamiento comercial.

## Puertas de publicación
No activar Google abierto ni reglas nuevas en producción hasta verificar aislamiento entre iglesias también en audio. No cambiar appId ni claves de almacenamiento sin migración. No publicar letras/audio sin derechos apropiados. Validar APK, PWA, tablet, Mac y modo avión. Suscripciones e invitaciones requieren backend privilegiado y pruebas antes de habilitarse.

## Prueba inicial
`node --test v2/model.test.js`
Este módulo aún no está conectado a la interfaz ni a Firestore. No reemplaza el sistema de permisos actual.

# Actualizaciones nativas de Alabanza
La APK sigue usando Capacitor con los archivos locales. No se navega a una URL remota.
El plugin Capgo descarga un ZIP firmado, comprueba SHA-256 y programa su activación con next(), no set(). El plugin restaura la versión anterior si el nuevo inicio no confirma notifyAppReady.
La clave pública se incrusta durante la compilación; sin ella la descarga permanece deshabilitada. La clave privada nunca se incluye en el APK o repositorio.

## Configuración única (en el Mac)
Generar la clave fuera de la carpeta del repositorio:
```sh
umask 077
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$HOME/alabanza-update-private.pem"
openssl pkey -in "$HOME/alabanza-update-private.pem" -pubout -outform DER -out "$HOME/alabanza-update-public.der"
export ALABANZA_UPDATE_PUBLIC_KEY="$(openssl base64 -A -in "$HOME/alabanza-update-public.der")"
npm install
npm run android:prepare
```
No regenerar la clave para cada release. Guardar respaldo privado seguro. Mantener el mismo applicationId y certificado Android para conservar los datos al actualizar la APK. No desinstalar la APK anterior.
En GitHub Settings > Secrets and variables > Actions, crear ALABANZA_UPDATE_PRIVATE_KEY con el contenido PEM privado (no pegarlo en chats ni commits).

## Publicación
El workflow manual Publish signed web bundle debe ejecutarse desde main, únicamente después de probar el cambio. Publica un GitHub Release firmado con el ZIP local, no con la página remota.
Si el repositorio o los releases no son accesibles públicamente, se requiere un alojamiento HTTPS alternativo para los paquetes: no incorporar tokens GitHub al APK.
Una release nativa nueva que cambie plugins o APIs debe usar otro identificador de compatibilidad y otro canal. No publicar bundles incompatibles por este canal.
Verificar que el ZIP tenga index.html en raíz y no incluya claves privadas, datos de usuarios o grabaciones.
## Pruebas antes de activar
Instalar APK con clave pública sobre la anterior. Iniciar sesión, descargar un pad y canción, agregar notas; cerrar app y abrir sin internet. Publicar bundle de prueba con cambio visible, abrir con internet desde inicio, cerrar y volver a abrir. Verificar sesión, notas, audio, versión y modo avión. Probar firma inválida y arranque defectuoso en un dispositivo de prueba. Comprobar que no se actualice mientras se toca. La recuperación automática cubre fallos de arranque, no todos los errores funcionales.

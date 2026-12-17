# MOP-13 para Windows y preparación de Steam

El cliente ejecuta el juego desde el disco con Electron. **La beta portátil funciona sin una cuenta de Steam.** La cuenta de Steamworks, el App ID y el Depot ID de Windows se necesitan para preparar la edición integrada. Ningún comando de este proyecto sube contenido ni publica la aplicación.

## Construcción reproducible de la beta

En la rama `codex/prototipo-windows`, usa Node 22 o posterior y ejecuta estos comandos desde la raíz. Descarga el [runtime oficial de Electron 45.8.1 para Windows x64](https://github.com/electron/electron/releases/tag/v45.8.1) en el directorio superior. El empaquetador verifica la huella SHA-256 antes de extraerlo. Windows utiliza tar.exe y Linux utiliza unzip.

```sh
npm ci
npm test
npm run package:win -- ../electron-v45.8.1-win32-x64.zip
```

El resultado es `dist-pc/windows/content`. Distribuye su contenido completo incluyendo las licencias. Para desarrollo puedes abrir `electron dist-desktop` después de `npm run build:desktop`. El build web sigue usando `npm run build`. Las compilaciones regeneran las carpetas de salida. Guarda fuera de ellas las copias a conservar.

### Pruebas sobre Windows

- En una cuenta Windows limpia arranca MOP-13.exe sin red y completa un turno. Alterna Cubierta 3D y POV, prueba escalas, F11, Alt + Intro, pérdida de foco, audio, rendimiento y mando físico. Comprueba el mapa, el radar, los modelos del vestuario y su rotación.
- Cierra y abre el cliente. Comprueba créditos, logros y ajustes. Con el prototipo anterior, verifica que los datos de su navegador integrado se importan en el perfil local vacío.
- Crea una sala con un segundo equipo. Prueba teclado y mando, conexión desde la web, desconexión y reentrada, capacidad de cuatro participantes y aceptación y rechazo del permiso de micrófono. Prueba las dos rutas de conectividad del servidor de producción y la voz desde dos redes diferentes.
- Prueba el final de una guardia diaria. Confirma la puntuación y el cambio de jornada a medianoche UTC. En cooperativo la prima es compartida y la decisión corresponde al anfitrión.

La campaña individual funciona sin red. El cooperativo usa el host HTTPS fijado en `scripts/prepare-desktop.mjs` con WebSocket y sondeo largo de respaldo. La voz utiliza WebRTC. El juego funciona sin micrófono. No declares compatibilidad completa con mando, voz o Steam Deck sin validar hardware y redes reales.

## Steamworks

1. Completa el [alta de Steamworks](https://partner.steamgames.com/doc/gettingstarted/onboarding?l=spanish) y obtén el App ID de MOP-13 y el Depot ID para Windows. Configura el ejecutable de lanzamiento como `MOP-13.exe` con directorio de trabajo en la raíz del depot. No guardes credenciales ni tokens en el repositorio.
2. Ejecuta `npm run steam:kit`. En `dist-pc/kit/logros.csv` se generan los 24 nombres de API, títulos y descripciones para dar de alta los [logros](https://partner.steamgames.com/doc/features/achievements). Es una hoja de referencia. Configura los permisos de cliente, añade los iconos y comprueba en un entorno de prueba que coinciden las claves. Los logros locales se concilian al cargar el perfil de Steam y al guardar. Una operación fallida se vuelve a intentar. Reiniciar los datos locales no elimina logros de Steam.
3. En [Steam Auto-Cloud](https://partner.steamgames.com/doc/features/cloud) configura la raíz `WinAppDataRoaming`, subcarpeta `MOP-13/Profiles/{64BitSteamID}`, patrón `progress.json`, sin recursión y para Windows. Reserva cuota suficiente para el límite de 1 MiB por partida. Excluye la configuración de equipo, los temporales y las copias. Prueba dos cuentas en un equipo, dos equipos por cuenta y una partida sin conexión con posterior conflicto. El perfil `local` se mantiene separado y nunca se asigna automáticamente a otra identidad.
4. Para generar la carpeta integrada, obtén el paquete con `npm pack steamworks.js@0.4.0 --ignore-scripts`. Comprueba los permisos de distribución del SDK y las dependencias nativas. El script contrasta la huella SHA-512 e incluye solo el enlace de Windows x64 y su licencia en la edición de Steam. El cliente valida la aplicación y la cuenta con Steam en el arranque. Un error evita abrir un perfil equivocado.

Ejemplo de PowerShell una vez asignados ambos números en Steamworks

```powershell
$env:MOP13_APP_ID = Read-Host "App ID de MOP-13"
$env:MOP13_DEPOT_ID = Read-Host "Depot ID de Windows"
npm run package:steam -- ../electron-v45.8.1-win32-x64.zip ./steamworks.js-0.4.0.tgz
```

5. Comprueba las carpetas `dist-pc/steam/content` y `dist-pc/steam/scripts`. El archivo `app_preview.vdf` del kit tiene marcadores hasta que se construye la edición integrada. En [SteamPipe](https://partner.steamgames.com/doc/sdk/uploading) usa la configuración generada con los números asignados. `Preview` vale `1` y se omite `SetLive`. Se trata de una previsualización del manifiesto. La subida a una rama privada es una operación independiente.
6. Antes de la distribución revisa licencias, firma, icono del ejecutable, avisos de privacidad, requisitos de red, versiones de Electron y Steamworks, capturas y ficha. Declara los recursos generados con asistencia de IA, incluida la portada y el atlas de materiales, según la [encuesta de contenido](https://partner.steamgames.com/doc/gettingstarted/contentsurvey?l=spanish). Valida en Steam la cuenta, el arranque, las invitaciones por código, la recuperación de progreso y los 24 logros antes de anunciar características de la tienda.

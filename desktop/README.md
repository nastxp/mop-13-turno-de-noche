# MOP-13 para Windows · Prueba individual

Este cliente abre el juego desde el disco con Electron. Ejecuta los mismos modos individuales, cuatro vistas y mezcla de audio que la web. El menú incluye **Salir al escritorio** y permite alternar pantalla completa con F11 o Alt + Intro. El perfil de escritorio se guarda localmente, separado de los datos del navegador.

## Preparar el cliente

Con Node.js y npm, desde la raíz del proyecto, ejecuta

```sh
npm ci
npm run build:desktop
```

El resultado es una aplicación Electron en `dist-desktop/`. Incluye el paquete de producción, un listado de los archivos que el protocolo interno puede servir, el proceso principal y las licencias. Para abrirla durante el desarrollo con una instalación de Electron 45.8.1, utiliza `electron dist-desktop`. La compilación normal de la web sigue usando `npm run build`.

## Preparar una prueba portátil

1. Descarga el [runtime oficial de Electron 45.8.1](https://github.com/electron/electron/releases/tag/v45.8.1) para Windows x64 y contrasta el SHA-256 con `SHASUMS256.txt` del mismo lanzamiento. Para una edición pública, revisa primero las actualizaciones disponibles.
2. En un directorio nuevo, extrae el paquete completo. Sustituye el ejemplo `resources/default_app.asar` por una carpeta `resources/app` con el contenido de `dist-desktop`. Debe quedar `resources/app/package.json`.
3. Cambia `electron.exe` y `electron_wer.dll` a `MOP-13.exe` y `MOP-13_wer.dll` respectivamente. Conserva los archivos vecinos y las licencias. Comprime la carpeta completa. Consulta la [guía de distribución](https://www.electronjs.org/docs/latest/tutorial/application-distribution).
4. Prueba en un perfil de Windows limpio. Sin conexión, inicia Historia, entra en Cubierta 3D, pulsa C para pasar a POV, comprueba los controles y termina un turno. Cierra y abre el juego para verificar que se mantiene el progreso.

## Antes de distribuir en Steam

- Verificar rendimiento, sonido, ratón, foco, guardado y salida en equipos físicos con Windows. Revisar la presentación del ejecutable, el icono y la firma de la aplicación.
- El prototipo desactiva las salas y la voz. La web utiliza rutas relativas en `/mp`. Para ofrecer cooperativo en PC habrá que elegir y probar un servidor accesible desde el cliente, el identificador de versión, las reconexiones y los permisos de voz. No se debe anunciar esta función en la ficha mientras esté pendiente.
- Revisar mandos y accesibilidad. Si se incorpora Steam Cloud, definir el archivo de progreso por cuenta, su migración, la recuperación de copias y la resolución de conflictos antes de activar la sincronización.
- Inventariar licencias y recursos creados con ayuda de IA, incluida la portada y el atlas de materiales. Revisar la [encuesta de contenido](https://partner.steamgames.com/doc/gettingstarted/contentsurvey?l=spanish).
- Completar la [incorporación de Steamworks](https://partner.steamgames.com/doc/gettingstarted/onboarding?l=spanish), preparar la ficha y probar la compilación en una rama privada antes de la revisión. El prototipo es independiente de Steam, sin App ID ni claves de publicación.

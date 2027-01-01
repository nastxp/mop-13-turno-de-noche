# MOP-13 · Preparación de Steam para Windows x64

La beta portátil 0.7.6 se abre extrayendo la carpeta completa y ejecutando `MOP-13.exe`. Se puede jugar en solitario sin red. La edición de Steam tiene su propio perfil, salas privadas y enlaces nativos. Los comandos del proyecto construyen y revisan archivos locales. Ninguno inicia sesión, cobra, envía contenido a Valve ni cambia una rama pública.

### Beta 7.6 · La embestida

En **Más modos → Desafíos → La embestida**, localiza la placa iluminada y mantén **E** junto a ella. Apártate de la franja roja en tres segundos. La espuma retrasa cuatro segundos el ataque si se usa antes de fijar la placa. Si el Ariete rompe el casco, usa **E** en la fisura para repararla. Bloquea dos de los tres ataques y sobrevive al turno.

### Beta 7.5 · Ecos de cubierta

Abre **Más modos → Desafíos → Ecos de cubierta**. Coloca una trampa con un clic y corre junto a ella con Mayúsculas. El aro azul indica que una rata ha oído el señuelo. Aléjate, espera la captura y mantén E junto a la trampa para recuperarla. Necesitas dos capturas por eco y sobrevivir 150 segundos. El traje refleja el esfuerzo al respirar y las suelas mojadas dejan huellas que desaparecen al secarse.

### Beta 7.4 · Coraza viva

En Más modos → Desafíos → Coraza viva, acércate a un Centinela y pulsa G cuando aparezca PULSO. Mientras sus placas estén abiertas, equipa la espuma (2) y dispara a uno de los dos. Tienes hasta siete segundos. Sobrevive y dispersa dos de las tres parejas. Usa Detalle en Mi conserje → Vestuario para ver el respirador y en Nave → Centinela para examinar la coraza.

### Beta 7.3 · Romper el cerco

En Más modos → Desafíos → Romper el cerco pulsa G cuando aparezca PULSO en el reloj o dispara espuma a un Rasgador. Sobrevive y rompe dos cercos en 150 segundos. En Historia puedes salvar a los tripulantes de una emboscada y cortar una sobrecarga reparando el panel de la sala.

### Beta 7.2 · Punto de fusión

En Más modos → Desafíos → Punto de fusión, elige la espuma (2) y enfría dos equipos antes de que se quemen. Cada sobrecarga dura 32 segundos. El visor de fauna muestra las fases del salto. Las criaturas compensan los giros y los golpes en ambas cámaras.

En Historia, las prioridades y las reparaciones modifican el siguiente turno y los cinco desenlaces de la travesía. Hay un desafío de tres minutos, Fatiga del casco. La opción Modo ligero se aplica al comenzar el próximo turno. La guía de la beta está en [docs/BETA-7.md](../docs/BETA-7.md).

Escribe `ECO13` y abre Historia para probar los dos rastreos de la caja negra. Elige Filtro o Turbina al fichar. La tripulación y las criaturas toman decisiones locales. Así se puede jugar sin red. La edición Steam deshabilita el piloto remoto tanto en el menú como en la pasarela de escritorio. En la beta portátil, cualquier prueba remota requiere un servidor operativo y un pase específico. Lee el manual de Turno vivo en `docs/TURNO-VIVO.md` del proyecto.

## Qué hacer ahora

1. Si solo quieres probar el juego, usa el ZIP portátil. Lee `LEEME.txt`. Sus logros se quedan en el equipo. El cooperativo de esta edición requiere el servidor web de MOP-13.
2. El titular completa el [alta de Steamworks](https://partner.steamgames.com/doc/gettingstarted/onboarding?l=spanish), la identificación, los datos fiscales y bancarios, los acuerdos y la tasa del producto en la web de Valve. Confirma los plazos del panel antes de anunciar una fecha. La revisión de la ficha y la del juego son procesos distintos.
3. En Steamworks localiza el **App ID de MOP-13** y el **Depot ID de Windows** que incluye la licencia de pruebas. Los dos números bastan para generar los archivos de compilación. No compartas contraseñas, códigos de Steam Guard, claves de editor ni datos bancarios.
4. Mientras se tramita el alta, revisa `FICHA.md`, las imágenes de tienda y `VALIDACION.md`. El código y los scripts de esta beta están en [la rama principal del proyecto](https://github.com/nastxp/mop-13-turno-de-noche/tree/main). El kit de preparación contiene las imágenes, los logros y la plantilla de ensayo.

## Construcción desde el código

Trabaja desde la raíz del proyecto con Node.js 22 o superior y npm. En Windows se utiliza `tar.exe` y en Linux se necesitan `tar` y `unzip`. Descarga [Electron 45.8.1 para Windows x64](https://github.com/electron/electron/releases/download/v45.8.1/electron-v45.8.1-win32-x64.zip) en la carpeta superior. El script comprueba la huella SHA-256 antes de extraerlo.

```powershell
npm ci
npx playwright install chromium
npm test
npm run package:win -- ../electron-v45.8.1-win32-x64.zip
npm run steam:check -- windows
npm run steam:kit
npm run steam:store
```

Los resultados aparecen en `dist-pc/windows/content`, `dist-pc/kit` y `dist-pc/store`. Los recursos de tienda utilizan el arte de portada de MOP-13. El comando de tienda admite `CHROMIUM_PATH` si ya existe un navegador compatible. Las capturas y el montaje de vídeo se entregan por separado. Conviene conservar las compilaciones de prueba fuera de las carpetas regeneradas.

## Ensayo sin App ID

```powershell
npm pack steamworks.js@0.4.0 --ignore-scripts --pack-destination ..
npm run steam:stage -- ../electron-v45.8.1-win32-x64.zip ../steamworks.js-0.4.0.tgz
npm run steam:check -- stage
```

El empaquetador verifica la huella SHA-512 del paquete e instala únicamente los componentes nativos de Windows x64 y su licencia en la carpeta de ensayo. El arranque del ensayo está bloqueado. El VDF conserva marcadores y la carpeta no se distribuye. Revisa las condiciones del SDK antes de distribuir componentes nativos. No uses identificadores prestados ni `steam_appid.txt`.

## Configuración en Steamworks con el producto asignado

| Sección | Configuración prevista |
| --- | --- |
| Lanzamiento | `MOP-13.exe` en la raíz del depot. Selecciona Windows de 64 bits. Sin parámetros obligatorios. |
| Paquetes de prueba | La licencia de los participantes debe incluir la aplicación y el depot de Windows. |
| Logros | Usa `logros.csv` como tabla de referencia para registrar las 24 claves exactas, textos ES y EN y permisos de desbloqueo por cliente. En `logros/` el sufijo `_locked` identifica el icono bloqueado. |
| Steam Auto-Cloud | Raíz `WinAppDataRoaming`. Subcarpeta `MOP-13/Profiles/{64BitSteamID}`. Patrón `progress.json`. Solo Windows, sin recursión. Reserva margen por encima de 1 MiB por perfil. |
| Comunidad y presencia | Carga `richpresence_english.txt` y `richpresence_spanish.txt`. Comprueba los siete estados en el [visor de Steam](https://steamcommunity.com/dev/testrichpresence). |
| Cooperativo | Sala privada por invitación para un anfitrión y hasta tres invitados. Steam transporta los mensajes. El anfitrión simula la nave y su salida termina la sesión. La comunicación de voz se realiza por el chat de Steam. |
| Ficha | Sube el arte de tienda y biblioteca por separado. Añade capturas y tráiler, revisa los textos y completa la encuesta de contenido y los requisitos medidos. |

El perfil portátil `local` permanece independiente. Los ajustes del equipo, temporales y copias de seguridad quedan fuera de Auto-Cloud. Los desbloqueos compatibles del perfil de Steam se reintentan al cargar o guardar. Reiniciar datos locales no borra los logros en Steam.

## Construcción integrada cuando existan ambos identificadores

Usa el mismo ZIP y el mismo paquete nativo del ensayo. Los números tienen que ser distintos y pertenecer al producto. Las comprobaciones locales de formato no demuestran la titularidad.

```powershell
$env:MOP13_APP_ID = Read-Host "App ID de MOP-13"
$env:MOP13_DEPOT_ID = Read-Host "Depot ID de Windows"
npm run package:steam -- ../electron-v45.8.1-win32-x64.zip ../steamworks.js-0.4.0.tgz
npm run steam:check -- steam
```

La carpeta `dist-pc/steam/content` contiene el cliente. `manifest.json` registra las huellas SHA-256 fuera del depot. El verificador revisa el ejecutable, nombre, iconos, archivos del juego, configuración nativa, logros y VDF. Las huellas detectan diferencias posteriores. No sustituyen la firma de código. Si aplicas una firma, revisa y vuelve a inventariar el contenido firmado antes de entregarlo.

## SteamPipe y beta privada

1. Utiliza el ContentBuilder del SDK autorizado y una cuenta propia con permisos de compilación. Primero prueba `dist-pc/steam/scripts/app_preview.vdf` con `run_app_build` en la consola de SteamCMD usando la ruta absoluta. `Preview` vale `1`. Estudia el registro de `dist-pc/steam/output` y el contenido del manifiesto.
2. Solo cuando el titular decida subir la compilación, selecciona `app_upload.vdf` desde esa misma carpeta. Este archivo se genera únicamente con los identificadores configurados. Omite `SetLive`. Una subida y la asignación del build a una rama son pasos independientes.
3. Crea una rama de pruebas con acceso restringido, asigna el build de forma manual, conserva el Build ID anterior y realiza las pruebas de `VALIDACION.md`. Comprueba que la rama predeterminada sigue intacta.
4. Antes de solicitar revisión, verifica la ficha, los requisitos, el precio, los avisos, las capturas, los derechos y que se puedan probar las funciones anunciadas. Sigue las instrucciones del panel de Valve para entregar la versión a revisión. El lanzamiento público requiere una decisión posterior del titular.

Documentación oficial de [SteamPipe](https://partner.steamgames.com/doc/sdk/uploading), [ramas](https://partner.steamgames.com/doc/store/application/branches), [logros](https://partner.steamgames.com/doc/features/achievements), [Steam Cloud](https://partner.steamgames.com/doc/features/cloud), [salas](https://partner.steamgames.com/doc/features/multiplayer/matchmaking), [presencia](https://partner.steamgames.com/doc/api/ISteamFriends#richpresencelocalization) y [recursos gráficos](https://partner.steamgames.com/doc/store/assets).

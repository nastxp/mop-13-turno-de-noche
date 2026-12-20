# MOP-13 · Control de la beta privada

Registra fecha, Build ID, rama, versión de Windows, CPU, GPU, controlador, memoria, resolución y resultado de cada prueba. Las cuentas A, B, C y D son cuentas autorizadas de prueba. Evita anotar datos personales o credenciales.

## Ya comprobable sin cuenta de desarrollador

- [ ] `npm test` termina sin fallos. Las pruebas de Steam usan una interfaz nativa simulada.
- [ ] `npm run steam:check -- windows` verifica recursos, ejecutable x64 y manifiesto de la beta.
- [ ] `npm run steam:check -- stage` valida la carpeta con los componentes nativos, los 24 pares de iconos, la presencia y el VDF de ensayo.
- [ ] La beta portátil excluye componentes nativos de Steam, perfiles personales, claves y archivos de desarrollo.
- [ ] Revisa cada recurso visual a tamaño real y las cápsulas en tamaño reducido.

## Turno vivo

- [ ] En Windows, terminar un turno con ECO13 y dos rastreos. Cerrar, abrir y comprobar la cinta y Doble núcleo en la misma nave.
- [ ] Con dos cuentas de Steam, comprobar la réplica del pacto y el radar de invitado sin pagos duplicados. Confirmar que no aparece el campo de piloto y que se deniega la ruta de asesoría.
- [ ] Revisar de nuevo la [encuesta de contenido](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) y el inventario de arte antes de enviar la versión final. Si se amplía el piloto a Steam, reevaluar contenido, protecciones, información al jugador y costes.

## Pendiente en Windows y Steamworks

| Prueba | Resultado esperado |
| --- | --- |
| Instalación limpia y verificación de archivos desde Steam | Abre la biblioteca correcta, se ve el casco en la barra y el ejecutable arranca sin servidor local ni navegador externo. |
| Lanzamiento por escritorio y desde la biblioteca | Una única ventana. Comprobar el reenvío del lanzamiento a Steam y el tratamiento de una instalación incompleta. |
| Sin red y Steam en modo desconectado | Registrar el arranque en modo desconectado con cuenta autorizada. El cliente portátil debe completar un turno sin acceso a Internet. |
| Controles y presentación | Probar F11, Alt + Intro, Alt + Tab, foco, escalado de Windows, teclado, ratón, mando físico y Steam Input. Revisar menús, mapas y puzles a 1280 × 720 y a 1920 × 1080. |
| Rendimiento | Medir tiempos de fotograma, memoria y estabilidad en los tres ambientes y ambas cámaras durante un turno completo. Repetir con fuego, criaturas, gravedad cero y reducción de efectos. |
| Perfiles | A guarda, B inicia partida en el mismo equipo y A vuelve. Ni ajustes ni créditos deben mezclarse. El perfil portátil sigue independiente. |
| Auto-Cloud | Abrir el progreso de A en otro equipo tras sincronizar. Confirmar que no se copian ajustes. Forzar un conflicto con perfiles desechables y verificar la copia elegida. |
| Logros | Desbloquear las 24 claves con acciones reales y cotejarlas con el CSV, los iconos y la superposición. Repetir un desbloqueo sin red y confirmar la conciliación al reconectar. |
| Presencia y superposición | Probar Shift + Tab y el botón de logros. Verificar los siete estados en español e inglés desde otra cuenta. No deben aparecer códigos de acceso ni identificadores personales. |
| Invitación en frío | A crea la sala e invita a B con el juego cerrado. Al aceptar en Steam, B confirma en el menú, sin escribir código. |
| Invitación en caliente | Repetir con B en el menú y durante un turno individual. La invitación no debe sacar a B de su partida. Probar rechazo y nueva invitación. |
| Cooperativo desde redes distintas | A, B, C y D juegan en la misma nave. Un quinto participante no entra. Confirmar control individual, llegada tardía, reparaciones, caída, gravedad, cobro único y reconexión. |
| Pérdida de conexión | Probar desconexión de invitado, salida del anfitrión y reentrada. Comprobar que vuelve al menú sin inventar recompensas ni asignar la nave a otro jugador. |
| Voz | Comprobar el chat de Steam. La edición integrada no inicia la captura del micrófono del juego. En la beta portátil probar permiso y denegación por separado. |
| Actualización | Instalar la siguiente versión en la rama privada. Revisar guardado, idioma y controles. Probar reversión del build con copia previa del perfil. |

## Criterios de entrega

Antes de avanzar, resolver cierres inesperados, daños en partidas, mezcla de cuentas, duplicación de premios y bloqueos de acceso. Documentar incidencias menores, medir requisitos y revisar licencias y derechos del material. La versión preparada aquí no acredita verificación de Steam Deck ni aprobación de Valve.

| Fecha | Build ID | Equipo | Prueba | Resultado | Incidencia o evidencia |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

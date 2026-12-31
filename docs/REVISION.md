# Revisión de MOP-13 · Turno de noche

**16 de diciembre de 2026** · Revisión inicial sobre `c7ef6ff` y segunda revisión audiovisual a partir de `2bcca97`. Se han revisado el cliente, la generación de la nave, las reglas de juego, la progresión, las salas, el servidor, el empaquetado y la documentación. La comprobación de extremo a extremo es local. El sitio público y sus credenciales quedan fuera de la prueba.

**29 de diciembre de 2026** · [Revisión gráfica con GÉNESIS](GRAFICOS.md). Cubierta y POV usan el mismo nivel de detalle. Se ha actualizado la escena de prueba de las dos cámaras.

## Qué probar primero

En **Vista**, elige **Cubierta 3D** y escribe `ORBITA` en la semilla. Empieza Historia, gira la rueda y pulsa `C` junto a la estación. En **POV**, usa las flechas o el ratón para mirar hacia abajo. Pulsa `Espacio` para fregar y mantén `E` para aclarar la herramienta en la estación. Alterna de nuevo con `C` o desde la pausa. El mapa, las tareas y el turno continúan.

| Cubierta 3D | POV |
|---|---|
| ![Estación del conserje](img/cubierta.webp) | ![Pasillo central visto desde el casco](img/pov.webp) |

Imágenes del lienzo 3D con encuadre controlado y sin el HUD. La [vista del laboratorio](img/laboratorio.webp) muestra los residuos y el mobiliario. La portada es una ilustración independiente.

## Fauna, resbalones y descanso

- La [rata, el Rasgador y el Glorp](img/fauna.webp) articulan las patas y el cuerpo según la distancia recorrida. La rata alterna carreras y pausas, el Rasgador despliega las garras y los Glorps contraen la boca. La babosa ondula el pie bajo el caparazón. En [POV](img/acecho.webp) se ve la misma animación desde el casco.
- La preparación del salto dura 117 ms para la rata y 205 ms para el Rasgador o el Glorp. Se puede interrumpir aturdiendo a la criatura. La trayectoria queda fijada al saltar. El daño base y el tiempo entre mordiscos se conservan.
- En el [resbalón](img/resbalon.webp) la velocidad inicial determina cuánto se deslizan las botas. El golpe se oye al contactar con el suelo. La frenada cambia en ese instante y el conserje se levanta apoyando las manos. Reducir efectos desactiva el balanceo adicional del casco.
- Cada [litera](img/literas.webp) admite una persona, aunque tenga dos accesos. La cabeza se alinea con la almohada del extremo norte. La posición para caminar permanece al lado de la cama. La camilla y la cápsula admiten al jugador mientras mantiene la interacción de curación en reposo.
- Los invitados reciben la cama por identificador, la fase y orientación del resbalón y el estado de cada criatura. Las poses no modifican las colisiones.

Las pruebas de frenada cubren 20, 30, 60, 90 y 144 Hz. También se comprueban la liberación de la litera, la curación, la ocultación de la herramienta y la interrupción de la embestida. Las capturas usan la semilla `ORBITA` y posiciones controladas para comparar los modelos.

## Segunda revisión de Cubierta 3D y POV

La [foto de grupo](img/equipo.webp) reúne a varios personajes en el pasillo para comparar sus modelos. Durante la partida se distribuyen por la nave.

- Los modelos se crean en Blender con los guiones de `art/blender/`. `compactar.mjs` los comprime con meshopt y añade una versión ligera de cada uno sobre los mismos vértices. Una nave completa descarga unos 13 MB, se guarda en la caché del navegador y no vuelve a pedirse. `grano.webp` reúne el microrrelieve de tela, metal, goma, quitina y pintura.
- `suit.ts` construye cada traje, las piezas del casco, las botas y las manos. El indicador de la muñeca cambia con la carga de la herramienta. `fauna.ts` distingue los robots aspiradores, la familia Glorp, las babosas, los roedores y las criaturas con patas articuladas.
- `motion.ts` en `src/core/` integra la velocidad y la distancia a partir del tiempo transcurrido. El cambio de cámara conserva la posición del conserje. Sus zancadas y los pasos de audio utilizan la misma fase. `src/gfx/deck/motion.ts` amortigua los giros y los desplazamientos que llegan por red.
- `DeckView.ts` conserva la resolución cuando la GPU está ocupada. Comprueba el fin del trabajo anterior con una valla de WebGL 2 para omitir envíos redundantes. Las pruebas con GPU por software permiten comprobar el funcionamiento, pero el rendimiento real requiere mediciones en cada dispositivo.
- `Score.ts` programa la música de *Último relevo* con el reloj de Web Audio. El motivo tiene 16 compases. La tensión modifica el pulso, el bajo y la percusión. `Foley.ts` recrea el entorno de cada sala. El mezclador atenúa la música ante avisos importantes y limita picos durante la superposición de efectos.

## Cambios y motivos

| Área | Comportamiento que se ha corregido o añadido | Código principal |
|---|---|---|
| Representación | La vista aérea y la de casco leen la misma nave. Los paneles frontales bajan en Cubierta. La cámara POV sigue al jugador y orienta la linterna. El apagón afecta a los materiales y a las luces. | `src/gfx/deck/DeckView.ts`, `ship.ts`, `crew.ts` |
| Coste gráfico | Se agrupan piezas por geometría y material, se descartan piezas fuera del encuadre y se limitan los píxeles internos. Reducir efectos conserva las sombras. El reflejo planar comparte una textura por vista y excluye el propio suelo, las manos recortadas y las partículas. | `src/gfx/deck/parts.ts`, `surfaces.ts`, `src/systems/IsoView.ts` |
| Compatibilidad | Sin WebGL 2 se avisa al inicio y se puede volver al menú. Una pérdida de contexto durante el turno abre la pausa local y permite redibujar si el navegador restaura el contexto. Canvas recibe colores reales en la iluminación 2D y se evitan velos blancos. | `src/scenes/GameScene.ts`, `src/systems/Lighting.ts` |
| Entrada | El menú admite Tab y conserva la semilla al ir a Opciones. La tienda vuelve a la evaluación correcta. Al perder el foco se sueltan controles. En 3D `Espacio` mantiene la herramienta incluso junto a una consola. `E` conserva la interacción. En POV táctil se separan mirar y usar. | `src/ui/UI.ts`, `Touch.ts`, `src/entities/Player.ts` |
| Reglas | En Zen, el director filtra sucesos graves e invasiones también al seleccionar profecías. En Zen e Infinito fichar la salida completa supervivencia sin penalización de abandono. Las restricciones de Sin agua y Solo fregona también se aplican al equipamiento extra. | `src/systems/EventDirector.ts`, `Evaluation.ts`, `src/scenes/GameScene.ts` |
| Misiones | Reloj común para las tareas y el HUD. El límite al 40 % de un turno de ocho horas marca las 01:12. Se comprueba el vencimiento antes de conceder el objetivo. | `src/config.ts`, `src/systems/MissionManager.ts` |
| Persistencia | Se conservan las preferencias y avances válidos al cargar datos parciales. Se validan cantidades, mejoras, listas y memoria sin borrar todo el perfil por un campo incorrecto. | `src/systems/SaveManager.ts` |
| Red | La apertura por HTTP tiene un límite de ocho segundos. Una desconexión rechaza la petición de sala pendiente. El motivo se muestra en el panel de multijugador. El menú del invitado pausa sus controles y la simulación del anfitrión sigue activa. | `src/net/Net.ts`, `src/main.ts`, `src/ui/UI.ts` |

El servidor también entrega la presentación PDF con `application/pdf` para que el navegador pueda mostrarla directamente.

## Límites de la vista actual

La lógica de movimiento y limpieza sigue operando sobre el plano de la nave. La inclinación del casco permite inspeccionar el suelo. El alcance se calcula según la herramienta y la dirección horizontal. Esto mantiene las mismas reglas para todos los participantes. Los personajes llevan cascos cerrados y se distinguen por el uniforme y los accesorios. Algunas expresiones y efectos del modo clásico conservan representaciones simplificadas en 3D.

## Seguimiento de la Beta 7.3 · 31 de diciembre de 2026

La revisión de diciembre detectó varios riesgos que ya tienen cobertura en el código. Los controles que se pueden repetir están en `tests/game.test.mjs`, `tests/world.test.mjs` y `tests/desktop.test.mjs`.

| Área | Comportamiento que se comprueba |
|---|---|
| Progreso | Salir de inmediato de un turno sin actividad deja el saldo y la experiencia intactos. En Historia sobrevivir permite avanzar. El parte distingue la misión pendiente y el progreso de noche incluso si el jefe queda vivo. |
| Personajes | Al salvar a una persona de un cerco se reduce su miedo, aumenta la relación y queda un recuerdo del lugar. Seguridad deja de perseguir a las criaturas que ya se retiran. |
| Criaturas | Las parejas respetan los obstáculos y dejan de coordinarse en gravedad cero. Romper un cerco exige una intervención. Se prueba el radar fuera de alcance, el impacto de espuma y el vencimiento del plazo. |
| Luz y entorno | El foco activo conserva prioridad al caminar entre dos llamas. Se comprueba la separación de las capas del mamparo en Dormitorios y el cambio entre calor y despresurización. |
| Variación del turno | Una sobrecarga se puede cortar desde el panel, incluso si lo arregla ingeniería. Enfriar el equipo con espuma deja el circuito pendiente. El daño exige una soldadura si se agota el tiempo. |
| Sonido | Cada aviso de caza sale de la posición de una criatura. Se mantienen los filtros de obstáculos y el cálculo de dirección en cada cámara. La intensidad de la mezcla aumenta al acercarse el salto. |
| Conservación del perfil | El bloqueo del almacenamiento muestra un aviso y el juego conserva los perfiles de versiones posteriores. La pasarela local del cliente portátil encamina las solicitudes de sala al servidor configurado. |

### Qué queda para valorar el objetivo de 99/100

El número de pruebas superadas no mide la calidad percibida. Para evaluar el objetivo de GÉNESIS falta contrastar los resultados con partidas en equipos físicos.

| Prueba | Criterio observable |
|---|---|
| iPhone y Windows x64 | Comparar Cubierta 3D y POV en Aurora con la semilla `SALA`. Registrar la cadencia y los tirones al pasar por Dormitorios, cambiar de sala y jugar con varias emergencias. Medir también el calentamiento tras un turno completo. |
| Estabilidad | Repetir diez reinicios en cada plataforma, comprobar la liberación de recursos y restaurar el contexto gráfico sin perder la partida. |
| Cooperativo | Probar cuatro participantes en redes distintas, una pérdida temporal de conexión y la salida del anfitrión. Comprobar la voz, los permisos, el silencio y el cierre del micrófono. |
| Jugabilidad | Pedir a jugadores nuevos que resuelvan un cerco y una sobrecarga sin indicaciones externas. Recoger tiempo de reacción, uso del radar y causas de los fallos para ajustar la dificultad. |
| Repeticiones y distribución | La semilla fija el mapa. Para reproducir la simulación completa habría que separar toda la aleatoriedad de la decoración. El lanzamiento en Steam sigue pendiente de la configuración de la aplicación y las pruebas de la compilación nativa. |

## Validación reproducible

Ejecutar `npm ci`, `npx playwright install chromium` y `npm test`. Si ya hay un Chromium compatible, se puede indicar `CHROMIUM_PATH` y omitir la descarga. El servidor de pruebas escucha en la interfaz local y usa un puerto temporal.

- `tests/world.test.mjs` comprueba las referencias de noches, desafíos, incidentes forzados e incompatibilidades, el cambio de día y los límites horarios. Genera 256 mapas y pide una ruta desde el inicio hasta una casilla interior por zona, 2.304 rutas en total. No cubre cada casilla ni los bloqueos que ocurren durante el turno.
- `tests/game.test.mjs` comprueba carga parcial, teclado, cambio de vista, fallback sin WebGL 2, pausa, tienda, Zen, Infinito, Sin agua y controles táctiles. En WebGL conserva semilla, posición y tareas al cambiar de cámara y verifica la eliminación de una mancha de café usando la fregona en POV.
- Las pruebas de movimiento comparan la integración a 30, 60, 120 y 144 Hz, el giro al pasar por ±π, los cambios de dirección y la respuesta junto a una pared. Las de audio renderizan una emergencia en `OfflineAudioContext` y verifican silencio, separación estéreo y margen de pico.
- La prueba cooperativa abre una sala local con un anfitrión isométrico por WebSocket y un invitado con POV y controles táctiles por sondeo HTTP. Ambos comparten semilla. Se comprueban pausa, informe y cierre de sala.
- El paquete local de producción devolvió HTTP 200 para `/`, `/healthz`, `/slides/`, el PDF, las fuentes WOFF2, la portada, el atlas de materiales y los tres módulos JavaScript.

La validación gráfica se hizo en Chromium con WebGL por software y emulación táctil. Quedan por medir GPU y móviles físicos, Safari, Firefox, redes externas, voz, sesiones de cuatro jugadores y pérdida prolongada de contexto. El cambio está diseñado para revisarse en una rama antes de desplegar.

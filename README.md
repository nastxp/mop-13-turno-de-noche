# MOP-13 · Turno de noche en el espacio

> «Puedes salvar la galaxia, pero si no has fregado el comedor, no cobrarás las horas extra.»

**Trabajo Fin de Máster · Máster de Desarrollo con IA**

**[Beta 7.6 · La embestida](docs/BETA-7.md)**

[Jugar a La embestida](https://khaki-elk-914724.hostingersite.com/?reto=ariete). El Ariete repliega la cresta y carga contra un mamparo. Sigue la flecha, mantén **E** junto a la pared marcada y sal de la franja antes de que pasen tres segundos. Necesitas bloquear dos de los tres ataques y sobrevivir 150 segundos. En **Nave → Ariete** puedes girar el modelo y ver cómo se prepara para cargar.

[Jugar a Ecos de cubierta](https://khaki-elk-914724.hostingersite.com/?reto=ecos). Coloca una trampa con el control derecho o con un clic. Corre junto a ella y aléjate cuando veas el aro azul. Necesitas dos capturas por eco y sobrevivir 150 segundos. Mantén E junto a la trampa para recuperarla. También puedes entrar desde **Más modos → Desafíos**.

El traje reacciona al esfuerzo, a los impactos y al uso de herramientas. Las botas dejan huellas al pisar agua y el sonido de los pasos de tus compañeros llega desde su posición en la nave.

En **Más modos → Desafíos → Coraza viva**, espera a que el reloj indique PULSO. Tócalo o pulsa G para abrir las placas de los Centinelas. Cuando veas el azul, toca ESPUMA en el reloj o pulsa 2 y rocía a uno. Dispersa dos de las tres parejas y sobrevive al turno.

En **Mi conserje → Vestuario** usa Detalle y Acción para ver el respirador y el trabajo con la fregona. En **Nave → Centinela** puedes abrir las placas y girar la criatura para examinar las branquias. El apoyo de las botas se corrige durante la zancada del conserje y de los tripulantes cercanos.

Entra en **Más modos → Desafíos → Romper el cerco**. Dos Rasgadores te siguen por rutas diferentes. Cuando el reloj indique **PULSO**, tócalo o pulsa G. También puedes rociar a uno con espuma. Desbarata dos de las tres emboscadas y sobrevive hasta las 06:00. El turno dura dos minutos y medio.

En Historia, Infinito y Caos puede saltar un panel y calentar un equipo de la misma sala. Repara el panel para resolver ambos problemas o enfría el equipo mientras ingeniería se encarga del circuito. Cuando salves a un compañero de una pareja de Rasgadores, recordará tu ayuda.

Prueba **Más modos → Desafíos → Punto de fusión**. Hay tres sobrecargas en dos minutos y medio. Sigue la alerta y apunta la espuma al equipo hasta que el calor baje al 15 %. Enfría dos equipos y termina el turno para superar el desafío. En móvil, la calidad de la escena 3D se adapta a la carga. Puedes cambiar esta opción antes de empezar el turno.

En la nave Aurora, prueba la semilla `SALA` en Cubierta 3D y camina junto a la ventana de Dormitorios. La Beta 7.1 estabilizó los bordes de los paneles y los carteles, suavizó los cambios de dirección y permitió que un compañero distraiga a una criatura para darte tiempo a escapar.

En Historia, elige entre Astillero, Rescate e Investigación antes de fichar. Las reparaciones, los rescates y las capturas cambian el desenlace de la travesía. Si solo tienes tres minutos, entra en Más modos → Desafíos → Fatiga del casco. Puedes probar la [versión de Windows y la preparación para Steam](desktop/README.md) o generar el HTML sin conexión con `npm run build:offline`.

**[Turno vivo](docs/TURNO-VIVO.md)**. Prueba la semilla `ECO13` en Historia. Elige un módulo al fichar, sigue la señal de la caja negra y descubre qué tripulantes recuerdan que les salvaste. El radar se activa tocando el reloj o con G. Las decisiones locales funcionan sin conectar una API.

MOP-13 es un simulador de conserje espacial con humor, dos cámaras 3D, y multijugador cooperativo online. Eres el
conserje del turno de noche de la nave **USC Desastre**: friegas, recoges, desatascas, capturas fauna alienígena y
sobrevives a incendios, brechas y jefes mientras la tripulación lo ensucia todo. Se juega en el navegador, sin
instalar nada, solo o con hasta 3 amigos más y chat de voz.

| Recurso | Enlace |
|---|---|
| 🎮 **Juego desplegado** | https://khaki-elk-914724.hostingersite.com |
| 💻 **Código fuente** | https://github.com/nastxp/mop-13-turno-de-noche |
| 🖥️ **Slides (HyperFrames)** | https://khaki-elk-914724.hostingersite.com/slides/ · [PDF en el repositorio](slides/MOP-13-presentacion.pdf) |
| 🎬 **Vídeo de presentación** | _Pendiente: añadir aquí la URL pública del vídeo_ |
| 🔑 **Usuario y contraseña de prueba** | No hacen falta: el juego no tiene login |

### Dos cámaras en una misma nave

En **Vista** elige **Cubierta 3D** para ver al conserje desde arriba o **POV · Primera persona** para mirar desde el casco. Pulsa `C` durante el turno o usa el menú de pausa para alternar sin perder tu posición. Cada jugador elige su propia cámara. La web pública sigue la versión de `main`.

| Cubierta 3D | POV · Primera persona |
|---|---|
| ![Conserje junto a su estación de limpieza](docs/img/cubierta.webp) | ![Vista del pasillo desde el casco](docs/img/pov.webp) |

Las dos cámaras comparten **un único nivel gráfico**. La lona de la estación reacciona a la ventilación y a la gravedad. Una fuga se refleja en las baldosas, la fregona deja marcas que se secan y las pantallas indican el oxígeno y la energía reales del turno. [Ver la comparación y las pruebas gráficas](docs/GRAFICOS.md).

**[Fatiga del casco](docs/FATIGA-DEL-CASCO.md)** se juega en **Más modos → Desafíos** o desde una sala. Refuerza dos de las tres fisuras y sobrevive al turno. El radar te da tiempo extra, pero su eco atrae a la fauna. En la pausa puedes preparar un informe de fluidez local.

El hangar prepara los modelos, las luces y la primera imagen mientras lees el parte. Al volver, el navegador puede reutilizar la nave guardada. Abre **Pausa → Rendimiento** para comparar la fluidez de las dos cámaras en tu equipo. [Cómo se hizo y cómo repetir las mediciones](docs/RENDIMIENTO.md).

Vistas exportadas del motor con la semilla `ORBITA`, la interfaz oculta y el encuadre ajustado para comparar las cámaras. [Ver el laboratorio](docs/img/laboratorio.webp) · [Tripulación reunida para comparar los trajes](docs/img/equipo.webp) · [Revisión técnica, pruebas y mejoras pendientes](docs/REVISION.md)

### Fauna del turno de noche

El Rasgador recoge las garras y baja el cuerpo antes de saltar. En cuanto se lanza, cambia de dirección para esquivarlo. La rata corre por ráfagas y el Glorp abre una boca llena de dientes al atacar.

| Cubierta 3D | Desde el casco |
|---|---|
| ![Rata, Rasgador y Glorp en el pasillo](docs/img/fauna.webp) | ![Mandíbulas del Rasgador en primera persona](docs/img/acecho.webp) |

[Caída sobre el charco](docs/img/resbalon.webp) · [Tripulación en las literas](docs/img/literas.webp). Estas capturas muestran posiciones preparadas dentro del motor.

---

## Índice

1. [Descripción general](#1-descripción-general)
2. [Funcionalidades principales](#2-funcionalidades-principales)
3. [Stack tecnológico](#3-stack-tecnológico)
4. [Arquitectura](#4-arquitectura)
5. [Instalación y ejecución](#5-instalación-y-ejecución)
6. [Estructura del proyecto](#6-estructura-del-proyecto)
7. [Despliegue](#7-despliegue)
8. [Presentación (slides)](#8-presentación-slides)
9. [Vídeo](#9-vídeo)
10. [Usuario y contraseña de prueba](#10-usuario-y-contraseña-de-prueba)

---

## 1. Descripción general

Los juegos de naves espaciales suelen ponerte en el puesto del capitán. MOP-13 cuenta la misma crisis desde abajo:
eres **MOP-13**, el conserje del turno de noche, y tu trabajo es que la nave esté limpia a las 06:00 mientras
todo se rompe a tu alrededor.

Cada turno empieza con un memorándum que asigna las tareas de la noche (fregar una sala hasta un porcentaje,
vaciar papeleras, eliminar residuos…). A partir de ahí la nave se simula sola: los tripulantes comen, duermen, van
al baño y trabajan, y por el camino ensucian, rompen cosas y provocan incidentes. Hay incendios, fugas de oxígeno,
plagas, apagones, inspectores corporativos y criaturas en la ventilación. Al final del turno recibes un informe con
créditos y experiencia para mejorar al conserje.

El tono es de comedia absurda («Si algo arde, puede ayudar. Si algo se mueve y es verde, no lo moje»), pero el
juego tiene sistemas reales: una simulación de necesidades para cada tripulante, emergencias encadenadas,
herramientas con carga y desgaste, progresión persistente y un multijugador cooperativo online con voz.
La nave, los muebles, el conserje, la tripulación, los enemigos y los 27 residuos son modelos creados en **Blender**, con esqueleto y animaciones propias. Los archivos `.glb` que carga el juego están en `src/gfx/deck/models/` y los guiones que los generan, en `art/blender/`. El fuego, el humo, las chispas y los bocadillos se dibujan con sombreadores. La portada usa una ilustración independiente en WebP.

### Elige tu nave

En la portada, pulsa **Nave** para inspeccionar la fauna, girar los modelos y embarcar. Las tres naves comparten las reglas de navegación. La arquitectura, la luz, los materiales y los enemigos varían según la nave.

| Nave | Interior | Peligro al arriesgar la prima |
|---|---|---|
| Aurora | Observatorio blanco con pasarelas de vidrio y luz fría | Fuga de criaturas del laboratorio |
| Fragua | Refinería con tuberías de cobre, costillas de acero y luces de sodio | Ratas en los conductos |
| Nexo | Remolcador de rescate con bobinas, cables y reflejos verdes | Insectos devoracables |

| Mi conserje → Vestuario | Nave → Nexo |
|---|---|
| ![Prueba del uniforme en el vestuario 3D](docs/img/vestuario.webp) | ![Parásito de inducción en el visor de Nexo](docs/img/nexo.webp) |
| **Radar en Cubierta 3D** | **Fragua en primera persona** |
| ![Un residuo detectado en Nexo](docs/img/radar.webp) | ![Pasillo de cobre en Fragua](docs/img/fragua.webp) |

[Cómo se diseñaron los retos de limpieza y qué probar en una partida](docs/DISENO-DE-TURNOS.md)

## 2. Funcionalidades principales

### La nave
- **8 salas y un pasillo central**: cabina de mando, comedor, baños públicos, laboratorio científico, ingeniería,
  dormitorios, enfermería y jardín hidropónico. El minimapa (`M`) muestra el porcentaje de limpieza de cada sala.
- **12 tipos de tripulante** (capitán, científica, ingeniero, cocinero, turista espacial, inspector corporativo,
  médica, robot de mantenimiento, seguridad, diplomático alienígena, pasajero paranoico y contrabandista).
  Cada uno tiene necesidades (hambre, fatiga, vejiga, trabajo y vida social) y elige qué hacer para cubrirlas.
- **29 tipos de incidente** en cuatro categorías:
  - *Cotidianos*: vómitos, bandejas al suelo, inodoros atascados, tuberías con fugas, la cafetera que explota…
  - *Técnicos*: cortocircuitos, incendios eléctricos, fugas de oxígeno, pérdida de gravedad, reactor sobrecalentado, apagón general.
  - *Invasiones*: Rasgadores, brotes de enfermedad, moho, roedores de chatarra, enjambres devoracables, babosa gigante…
  - *Absurdos*: el capitán organiza una fiesta, una tormenta espacial, la IA de la nave declara una mancha obra de arte, los altavoces mienten…
- **Fauna que contraataca**: glorps, Rasgadores, babosas, ratas, insectos y aspiradoras rebeldes.
- **Indicadores de la nave**: limpieza, integridad, energía, oxígeno, moral y contagio.
- **Cubierta 3D y POV** se pueden elegir en la portada y en Opciones. Las preferencias de cámaras retiradas se migran a Cubierta 3D.
- Ambas cámaras necesitan WebGL 2. Si el dispositivo no lo admite, se muestra un aviso y se puede volver al menú. La resolución sigue la densidad de pantalla hasta el equivalente a 3840 × 2160 píxeles y el límite de la GPU. «Reducir efectos» suaviza temblores, destellos y movimiento ambiental. Se conservan las sombras dinámicas y la nitidez.
- **Gravedad cero**. Si falla el panel del puente, los conserjes, la tripulación, los bichos, los jefes y los drones flotan. La inercia se conserva, los impactos en mamparos cambian el rumbo y las brechas atraen los cuerpos. Las literas se liberan y se suspenden los resbalones. Los objetos sueltos también se desplazan. Los muebles, las consolas y las trampas instaladas siguen anclados. Al reparar el panel, todos descienden de forma gradual. En la misión Gravedad cero la avería dura todo el turno.
- **Movimiento** con aceleración y frenada progresivas. La palanca táctil regula la velocidad y los pasos siguen la distancia recorrida. El giro del casco con flechas o palanca también tiene aceleración. El ratón mantiene el giro directo.
- **Sonido** con pasos en seco y en mojado, puertas, ventilación y maquinaria. Usa auriculares para localizar las brechas y los incendios. El tema original *Último relevo* cambia de ritmo durante las emergencias y la fiesta del capitán.

### Las herramientas (teclas 1–8)
| Tecla | Herramienta | Para qué sirve |
|---|---|---|
| 1 | Fregona básica | Limpia casi todo; se satura y deja el suelo mojado (la gente resbala) |
| 2 | Pistola de espuma selladora | Sella fugas y apaga fuegos |
| 3 | Aspiradora espacial | Sólidos y criaturas; hay que vaciar el depósito |
| 4 | Desinfectante industrial | Moho, contagios y curar tripulantes |
| 5 | Pulverizador criogénico | Congela lo que se mueve |
| 6 | Trampas para plagas | Roedores e insectos |
| 7 | Dron de limpieza | Aspira sólidos por su cuenta (mejora desbloqueable) |
| 8 | Superfregona experimental | El legado de MOP-1 (secreto) |

### Modos de juego
- **Historia**: un turno de prueba y 9 noches con misión propia. Tres terminan con un jefe: el Glorp del Baño 7,
  la Reina del Moho y el Rey Aspirador.
- **Guardia diaria** de tres minutos, con una nave y una semilla comunes que cambian a las 00:00 UTC. El récord del día se guarda en el perfil local.
- **Turno infinito**: aguantar todo lo posible y batir el récord.
- **Limpieza zen**: sin emergencias graves.
- **Modo caos**: todo a la vez.
- **14 desafíos** que incluyen las 9 misiones de la historia, 4 turnos con reglas especiales y [Fatiga del casco](docs/FATIGA-DEL-CASCO.md), una carrera de tres minutos para evitar la descompresión.
- **Semilla de nave**: con la misma semilla se genera la misma nave.

### Paneles de mantenimiento

En **Más modos → Taller de prácticas** puedes probar las cinco intervenciones, repetirlas y ver cuántas has resuelto en la sesión. No hay reloj ni se modifica tu progreso.

Acércate a una avería y pulsa **E** (teclado o pantalla táctil) o **A** (mando). Elige una pieza con el ratón, un toque, su número o el mando. **Activar guía** indica el siguiente movimiento. Puedes cancelar con **Esc** o **B**. El turno continúa y el arnés te sujeta mientras trabajas, incluso sin gravedad.

| Avería | Qué hay que hacer |
| --- | --- |
| Inodoro | Bombea tres bares o purga dos hasta la presión marcada y descarga. |
| Cortocircuito o generador | Gira los contactos hasta que la corriente llegue de IN a OUT y alimente todas las piezas. |
| Fuga | Alinea los tres volantes hacia arriba. Cada giro también mueve el volante contiguo a la derecha. |
| Golpe de ariete | Tienes 36 s para reparar la tubería antes de que falle el cuadro. El criopulverizador detiene la cuenta durante 40 s. Puedes confiar la reparación al equipo y secar el suelo. |
| Brecha | Aprieta los pernos por parejas opuestas siguiendo la luz del parche. |
| Reactor | Combina los módulos para sumar la potencia indicada en MW. |

El kit de reparación y la especialidad de emergencias reducen los pasos. En cooperativo, el anfitrión valida cada movimiento. Si otro conserje o un técnico resuelve la misma avería, el panel se retira sin duplicar la recompensa.

### Prima de la cuadrilla

Retira cuatro residuos sin dejar pasar más de 12 segundos entre uno y otro. Si esperas nueve segundos, cobras 12 CR. Si aceptas el riesgo, la nave sufre una incidencia y tendrás 45 segundos para retirar seis residuos más. El éxito vale 36 CR en total. Si se agota el tiempo pierdes solo esa prima. Hay hasta dos oportunidades por turno, salvo en Zen. Si queda poco tiempo, cobras la cantidad básica directamente.

En cooperativo cuentan las limpiezas de todo el equipo. El anfitrión decide si arriesgar la prima. Cada jugador puede usar el radar de residuos cercanos cada nueve segundos.

### Progresión (perfil local)
- **Créditos y experiencia** al final de cada turno.
- **Taquilla de mejoras**: 12 mejoras en 5 ramas (Limpieza, Tecnología, Supervivencia, Movilidad y Mantenimiento).
- **Especialización** a partir del nivel 5: conserje sanitario, técnico de emergencias, cazador de plagas o especialista antigravedad.
- **Mi conserje → Vestuario** permite girar el modelo 3D, probar los uniformes y accesorios disponibles por nivel y guardar la combinación.
- **24 logros** y un **archivo secreto** con notas escondidas bajo la suciedad, un calcetín misterioso, un inodoro profético…

### Multijugador cooperativo online
- Hasta **4 conserjes** en la misma nave. El anfitrión crea una sala y comparte un **código de 5 letras** o un enlace `?sala=CÓDIGO`.
- El anfitrión elige el modo (Historia, Guardia diaria, Infinito, Zen o Caos). Quien entra más tarde aparece directamente en la nave.
- Si un conserje cae, Recursos Humanos envía un repuesto a los 10 s.
- Al terminar, todos reciben el mismo informe y cada uno cobra en su propia partida guardada.
- **Chat de voz** en la sala y en la pausa: micrófono abierto o pulsar para hablar (`V`), y voz por proximidad opcional.
- Si el alojamiento bloquea WebSocket, el juego cambia solo a sondeo HTTP.

### Controles
| Acción | Teclado y ratón |
|---|---|
| Moverse / correr | `W` `A` `S` `D` / `Shift` |
| Alternar Cubierta 3D y POV | `C` o menú de pausa |
| Acercar y alejar en Cubierta 3D | Rueda del ratón |
| Mirar en POV | Flechas o ratón tras hacer clic. `Esc` libera el cursor |
| Usar herramienta | Clic o `Espacio` |
| Radar de residuos | `G`, derecha de la cruceta o pulsar el reloj |
| Arriesgar la prima | `F`, botón B del mando o pulsar la oferta |
| Cambiar herramienta | `Q` o `1`–`8` |
| Abrir una reparación (pulsar) o interactuar con otros objetos (mantener) | `E` |
| Tareas · mapa · pausa | `Tab` · `M` · `Esc` |
| Silenciar / hablar (multijugador) | `V` |

Con mando estándar, usa la cruceta para recorrer los menús, A para aceptar y B para volver. En **Cómo jugar** encontrarás los controles de cada cámara.

En móvil puedes activar los controles táctiles desde *Opciones*. En POV, la palanca izquierda mueve al conserje, la derecha orienta el casco y **USAR** acciona la herramienta. El conserje limpia a la distancia propia de cada herramienta en el plano del suelo. Inclina la mirada para ver mejor el área de trabajo.

## 3. Stack tecnológico

| Capa | Tecnología | Detalle |
|---|---|---|
| Lenguaje | **TypeScript 5.8** | Modo `strict` |
| Motor del juego | **Phaser 3.90** | Escenas, entrada, cámara y render en canvas/WebGL |
| Build | **Vite 6** | Servidor de desarrollo y bundle de producción en `deploy/dist/` |
| Gráficos | **Three.js r187** y Canvas | Modelos y animaciones de Blender en `src/gfx/deck/models/`, materiales e iluminación en `src/gfx/deck/`. Visores interactivos de vestuario y fauna en `Showroom.ts` |
| Sonido | **Web Audio API** | Mezcla estéreo en `src/systems/AudioManager.ts`, música y efectos en `src/systems/audio/` |
| Interfaz | HTML + CSS | Menús y HUD en `src/ui/` con fuentes locales *Chakra Petch* y *Barlow* |
| Tiempo real | **WebSocket (RFC 6455) propio** + sondeo HTTP largo | Salas del multijugador, sin librerías |
| Voz | **WebRTC** | Audio directo entre navegadores; STUN público y TURN opcional |
| Servidor | **Express 5 en Node.js** | Web, estado y salas en el mismo puerto de Node. WebSocket y sondeo HTTP comparten las salas. |
| Persistencia | `localStorage` | Partida guardada, nombre de jugador y ajustes de voz |
| Despliegue | **Hostinger** (aplicación Node.js) | También preparado para VPS con PM2 + Nginx |
| Presentación | **HyperFrames 0.9.86** + GSAP | Slides hechas con HTML, navegables en el navegador |

## 4. Arquitectura

### El juego (`src/`)

- `main.ts` inicia Phaser. `BootScene` prepara las texturas base y `GameScene` dirige la partida.
- `DeckView` lee el mapa y las entidades de la simulación. Dibuja la escena 3D en un lienzo adicional y traduce las coordenadas del puntero. Los cuatro modos comparten colisiones, tareas y estado de red.
- La partida se reparte en **sistemas** independientes (`src/systems/`): limpieza, emergencias, contaminación,
  enfermedades, combate, jefes, iluminación, misiones, evaluación, guardado, secretos, humor…
  Se comunican mediante un bus de eventos (`src/core/EventBus.ts`).
- Las **entidades** (`src/entities/`) son el conserje, la tripulación (con su simulación de necesidades) y las criaturas.
- Los **datos** del juego (`src/data/`) están separados de la lógica: salas, herramientas, residuos, tripulación,
  incidentes, misiones, mejoras y textos.
- La aleatoriedad usa un generador con semilla (`src/core/Rng.ts`); por eso la misma semilla genera la misma nave.

### El multijugador

```mermaid
flowchart LR
    subgraph HOST["Navegador del anfitrión"]
        H["Phaser: simula la nave entera<br/>tripulación, criaturas, fuego, suciedad"]
    end
    subgraph SRV["Servidor Node.js (deploy/server.js)"]
        S1["Estáticos dist/ y slides/<br/>brotli, gzip, ETag"]
        S2["Salas /mp<br/>WebSocket o sondeo HTTP"]
        S3["/mp/ice: STUN y TURN"]
    end
    subgraph GUEST["Navegadores invitados"]
        G["Phaser: mueve a su conserje<br/>y pinta el estado recibido"]
    end
    H -- "tx: estado de la nave" --> S2
    S2 -- "rx" --> G
    G -- "up: entradas y acciones" --> S2
    S2 -- "up" --> H
    H <-. "voz WebRTC P2P (señalización 'sig' por el servidor)" .-> G
```

- **El anfitrión manda**: su navegador simula la nave completa y envía el estado a los invitados (`src/net/Sync.ts`).
  Los invitados solo envían sus entradas y el anfitrión aplica sus herramientas, así que la suciedad que friega uno
  desaparece para todos.
- **El servidor solo reenvía mensajes** entre los miembros de cada sala (`create`, `join`, `tx`, `up`, `sig`, `bye`,
  `ping`). No guarda nada: las salas viven en memoria.
- **Dos transportes** (`src/net/Net.ts`): WebSocket implementado a mano sobre `http` (con ping cada 25 s y límite de
  4 MB por mensaje) y, como alternativa, sondeo largo HTTP en `/mp/open`, `/mp/send`, `/mp/recv` y `/mp/close`.
- **Voz** (`src/net/Voice.ts`): WebRTC entre cada pareja de jugadores; el servidor solo reenvía la señalización.
- **Servidor de estáticos** con compresión brotli/gzip en memoria, `ETag`/304, caché inmutable para `assets/`,
  cabeceras de seguridad (`nosniff`, `SAMEORIGIN`, `Permissions-Policy`) y bloqueo de rutas que intentan salir de su carpeta.
- **Endpoints de servicio**: `/healthz` (`ok · salas N`) y `/mp/ice` (servidores ICE para la voz, configurables con
  `STUN_URLS`, `TURN_URLS`, `TURN_USER` y `TURN_PASS`).

## 5. Instalación y ejecución

Para desarrollar y probar se recomienda Node.js 22 o superior. El servidor de producción admite Node.js 18.

```bash
git clone https://github.com/nastxp/mop-13-turno-de-noche.git
cd mop-13-turno-de-noche
npm ci
```

### Desarrollo

```bash
npm run dev          # juego con recarga en caliente en http://localhost:5173
```

Para probar el **multijugador** en desarrollo hace falta también el servidor, porque Vite le reenvía `/mp`.
En otra terminal:

```bash
npm run deploy:prepare   # prepara deploy/ con los últimos cambios
npm start                # servidor en http://localhost:3000
```

Otros comandos:

```bash
npm run typecheck    # comprobación de tipos
npm run build        # compila directamente en deploy/dist/ y prepara la publicación
npm run preview      # sirve deploy/dist/ en http://localhost:4173
```

El banco interno `gfx-preview.html` queda fuera de la compilación. Las dos cámaras, el vestuario y la selección de nave se prueban dentro del juego.

### Pruebas automáticas

```bash
npx playwright install chromium
npm test
```

También se puede indicar la ruta de un Chromium compatible mediante la variable de entorno `CHROMIUM_PATH`. El comando compila, levanta un servidor local temporal y comprueba la navegación, los datos de las misiones, el reloj, el vestuario, la flota, las cámaras, la gravedad cero y la recuperación, la guardia diaria, las primas, la limpieza, la respuesta de los controles, el audio estéreo, el guardado, el cooperativo, el descanso en cama, los resbalones y la embestida del Rasgador. Las pruebas 3D utilizan WebGL 2 con SwiftShader.

### Versión de producción en local

```bash
npm run deploy:prepare   # compila el juego y prepara la presentación en deploy/
npm start                # http://localhost:3000 (juego) y http://localhost:3000/slides/ (presentación)
```

Para probar el multijugador, abre una segunda ventana (o un navegador distinto), pulsa
**Multijugador cooperativo → Unirse** y escribe el código de la sala.

| Variable | Para qué | Por defecto |
|---|---|---|
| `PORT` | Puerto HTTP | `3000` |
| `HOST` | Interfaz de escucha | `0.0.0.0` |
| `MP_QUIET` | `1` desactiva los mensajes de las salas en consola | — |
| `STUN_URLS`, `TURN_URLS`, `TURN_USER`, `TURN_PASS` | Servidores ICE para el chat de voz | STUN públicos de Google |

> El chat de voz necesita HTTPS (o `localhost`) porque el navegador solo da acceso al micrófono en contextos seguros.

## 6. Estructura del proyecto

```
mop-13-turno-de-noche/
├── src/
│   ├── main.ts            ← crea el juego de Phaser y conecta el menú
│   ├── scenes/            ← BootScene (genera las texturas) y GameScene (la partida)
│   ├── entities/          ← conserje, tripulación y criaturas
│   ├── systems/           ← limpieza, emergencias, combate, jefes, iluminación, guardado…
│   ├── gfx/               ← recursos de simulación y motor 3D de Cubierta y POV en deck/ (modelos en deck/models/)
│   ├── data/              ← salas, herramientas, residuos, tripulación, incidentes, misiones, mejoras y textos
│   ├── net/               ← multijugador: conexión, sincronización y voz
│   ├── ui/                ← interfaz HTML (menús, opciones, minimapa, controles táctiles) y estilos
│   ├── world/             ← mapa de la nave y navegación
│   └── core/              ← bus de eventos, aleatoriedad con semilla y utilidades
├── tests/                 ← pruebas de navegador y generación de mundos
├── docs/                  ← revisión técnica e imágenes de las cámaras
├── index.html             ← página del juego
├── server.js              ← entrada Node.js en la raíz para hPanel
├── art/blender/           ← guiones de Blender que generan los modelos y animaciones
├── gfx-preview.html       ← banco de pruebas gráfico (solo desarrollo)
├── vite.config.ts · tsconfig.json · package.json
├── deploy/                ← lo que se sube al servidor
│   ├── server.js          ← servidor Node.js: estáticos, salas (/mp), /healthz, /mp/ice y /slides/
│   ├── package.json       ← aplicación Express independiente de Vite
│   ├── smoke.cjs          ← prueba de arranque local con npm run deploy:prepare
│   ├── dist/ y slides/    ← recursos publicados
│   ├── verify.cjs         ← comprueba los recursos con release.json
│   ├── adviser.cjs        ← piloto opcional del servidor
│   └── README.md          ← guía de despliegue (Hostinger y VPS)
├── scripts/
│   └── prepare-deploy.mjs ← copia slides/ y las licencias y genera release.json
├── slides/                ← presentación del TFM hecha con HyperFrames
│   ├── index.html         ← mazo navegable (reproductor + controles de HyperFrames)
│   ├── composition/       ← la composición: 13 escenas, fuentes, capturas y GSAP
│   ├── vendor/            ← reproductor de HyperFrames 0.9.86
│   └── MOP-13-presentacion.pdf
├── docs/img/              ← capturas para este README
└── README.md
```

## 7. Despliegue

La portada está alojada en **Hostinger**. Las salas y la IA opcional requieren que se ejecute el servidor Node.js. Comprueba cada ruta tras publicar.

- **URL:** https://khaki-elk-914724.hostingersite.com
- **Estado del servidor:** https://khaki-elk-914724.hostingersite.com/healthz
- **Presentación:** https://khaki-elk-914724.hostingersite.com/slides/

### Opción A · Hostinger conectado a este repositorio de GitHub

La carpeta `deploy/` de `main` es una aplicación Express completa. Incluye su propio `server.js`, las dependencias de producción declaradas en npm, el cliente compilado y la presentación. Hostinger puede instalarla sin herramientas de desarrollo.

| Campo | Valor |
|---|---|
| Preajuste del framework | Express |
| Rama | `main` |
| Versión de Node | 22.x |
| Tiempo de ejecución | Node.js |
| Directorio raíz | `deploy` |
| Gestor de paquetes | npm |
| Comando de compilación | `npm run build` |
| Archivo de entrada | `server.js` |

Con la integración Git de hPanel y el despliegue automático activo, cada cambio de `main` inicia la publicación. El servidor escucha en el puerto asignado por la plataforma. El registro de compilación debe incluir **Express preparado** y el identificador de versión. Ejecuta `npm run check:online` desde el mismo código para verificar la versión del cliente, la cabecera de `/healthz` y la respuesta de `/mp/ice`.

También se puede usar `./` como raíz del repositorio. En ese caso `npm run build` recompila con Vite y ejecuta la misma verificación. Si solo se instalan dependencias de producción, usa `npm run hostinger` con los recursos de `deploy/` ya compilados.

**Al cambiar el juego o la presentación**, ejecuta desde la raíz del repositorio `npm ci` y `npm run build`. Incluye los cambios de `deploy/dist/`, `deploy/slides/` y `deploy/release.json` en el mismo commit que los fuentes. La compilación raíz regenera esas carpetas. Los cambios hechos directamente en ellas se sobrescriben.

Si LiteSpeed no encuentra `nodejs/server.js`, consulta la [comprobación de la implementación](deploy/README.md#comprobación-tras-publicar). Una portada que carga desde `/deploy/dist/` solo confirma que los archivos del juego están disponibles.

### Opción B · Subir un zip

1. Ejecuta `npm run deploy:prepare` desde la raíz del repositorio.
2. Comprime los archivos versionados con `git archive --format=zip -o mop13-hostinger.zip HEAD:deploy`. Incluye los últimos cambios en el commit antes de generar el ZIP.
3. En el directorio que contiene `server.js`, ejecuta `npm ci --omit=dev`, `npm run build` y `npm start`. hPanel instala las dependencias y arranca la aplicación automáticamente.

La guía paso a paso (hPanel, VPS con PM2 + Nginx, cabeceras para WebSocket y TURN para el chat de voz) está en
[deploy/README.md](deploy/README.md).

## 8. Presentación (slides)

- **Online:** https://khaki-elk-914724.hostingersite.com/slides/ (la sirve el mismo servidor del juego)
- **PDF:** [slides/MOP-13-presentacion.pdf](slides/MOP-13-presentacion.pdf)
- **En local:** con `npm run deploy:prepare && npm start`, abre http://localhost:3000/slides/

Las slides están hechas con [HyperFrames](https://hyperframes.heygen.com): cada slide es una escena HTML de
1920×1080 dentro de una composición con línea de tiempo GSAP, y el componente `<hyperframes-slideshow>` añade la
navegación. Se avanza con las flechas o la barra espaciadora, y la tecla `P` abre la vista de público con notas
del presentador. Para editarlas o presentarlas con el servidor de HyperFrames:

```bash
cd slides
npm install
npm run present   # modo presentador
npm run check     # validación de HyperFrames
```

## 9. Vídeo

_Pendiente: añadir aquí la URL pública del vídeo con la explicación del proyecto y la captura de pantalla._

## 10. Usuario y contraseña de prueba

El juego **no tiene login**. Basta con abrir la URL y pulsar **Historia · Noche 1**. La partida se guarda en el
navegador de cada jugador (`localStorage`) y el servidor no guarda ningún dato.

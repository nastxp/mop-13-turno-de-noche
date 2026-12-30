# MOP-13 · Preparar la nave y medir la fluidez

30 de diciembre de 2026 · Revisión de Cubierta 3D y POV con GÉNESIS

Para comprobar el resultado, elige Historia, Aurora y la semilla `ORBITA`. Ficha, camina, cambia de cámara con **C** y abre **Pausa → Rendimiento**. En móvil también puedes cambiar de cámara desde la pausa. El panel separa las dos perspectivas y muestra qué formato de textura se ha cargado.

## 1. Gestionar el conocimiento

La portada ya pedía los modelos de Blender. Quedaba trabajo pendiente al iniciar la simulación, como montar el traje y compilar materiales. En la enfermería, al cruzar el umbral de distancia cambiaban las lámparas y una misma mancha de agua podía tener malla, sombra y reflejo. Son problemas distintos. Una descarga anticipada ayuda con el primer uso. Los cambios de brillo requieren estabilizar la escena mientras se camina.

## 2. Explorar posibilidades

| Alternativa | Ventaja | Coste o límite |
| --- | --- | --- |
| Cargar las tres naves al entrar | Cambiar de nave al instante | Más memoria y tráfico para quien solo juega una |
| Hornear toda la luz | Menos trabajo por imagen | La sombra no acompaña a las puertas, el mobiliario, la gravedad o un apagón |
| Preparar la nave elegida y reutilizar el trabajo estable | Se conserva el detalle al jugar | El primer fichaje puede tardar algo más |

## 3. Negar las limitaciones asumidas

Un solo nivel gráfico para ambas cámaras. El ajuste de accesibilidad reduce el movimiento. Las instancias conservan sus matrices si no han cambiado, las caras invisibles de los mamparos en POV se descartan y las cajas del casco proyectan las sombras de las paredes. La vista principal conserva la malla cercana. Los reflejos y las sombras de varias piezas comparten los vértices con una versión de menos triángulos. La luz direccional avanza por pasos de un texel en el espacio de la sombra. Los apliques conservan la malla al acercarse.

## 4. Enlazar conceptos

- **Hangar.** Desde la portada se preparan los GLB comunes y los del casco elegido. Se abren hasta tres paquetes a la vez. Meshopt usa uno o dos trabajadores según el equipo. La aplicación conserva en IndexedDB una copia por nombre lógico de los modelos y de la textura KTX2, ligada a la URL versionada. Puede empezar de nuevo si se deniega el almacén, cambia el fichero o falla una lectura. Los pases, el tráfico del piloto y las partidas quedan fuera de ese almacén.
- **Materiales.** Ocho capas de 512 × 512 en una matriz de texturas KTX2/Basis con diez niveles de detalle. El navegador usa el WebP original si no hay formato compatible o si falla el transcodificador. La textura pasa de 689 110 a 499 336 bytes. La primera visita puede descargar más datos al necesitar también el transcodificador JS y WASM, que se sirve desde el propio dominio.
- **Primera imagen.** Mientras se lee el parte, el juego monta el traje y los brazos, prepara las texturas y el reflejo, compila materiales y dibuja la primera imagen. Si se pulsa Fichar antes de terminar, continúa la misma preparación. El reloj local espera. En una sala ya iniciada el anfitrión mantiene el tiempo común.
- **Agua.** Los rastros físicos reutilizan hasta 60 objetos. La capa de humedad combina charcos y huellas con el máximo por celda. La segunda componente controla las ondas del surtidor. La cámara puede moverse sin cambiar esa textura. En ingravidez se retira la película y se ven los residuos suspendidos. Los invitados reciben también el riesgo eléctrico, la congelación y el parche.
- **Equipo.** Eclipse cambia la silueta y los materiales del cuerpo sobre el esqueleto original. Los brazos de POV conservan solo los vértices necesarios. Ratas e invasores anticipan la amenaza con cabeza, orejas o mandíbula. Recuerdan el último lado de esquiva y evitan suelos electrificados. Los avisos de la tripulación tienen en cuenta la profesión y la relación con el jugador. El piloto muestra si está consultando, ha intervenido o ha cedido el control a la IA local.
- **Sonido.** El primer gesto habilita la preparación de las seis voces musicales en intervalos libres. Se reutilizan al repetir el turno. Las fuentes situadas en la nave se orientan según la cámara de cada jugador. Una pared atenúa los agudos. La cercanía del fallo de presión modifica la música.

## 5. Simular y experimentar

Prueba local en Chromium con WebGL 2 por software, 800 × 464 píxeles. La referencia es `139ee2e`. Se usaron Aurora, Historia, `ORBITA`, la estación inicial y el mismo encuadre. Se detuvo el bucle tras fichar y se sumaron las pasadas de la imagen, incluidas las auxiliares. Las cifras pueden variar ligeramente con la animación.

| Cámara | Llamadas antes | Llamadas después | Triángulos antes | Triángulos después | Reducción de triángulos |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cubierta 3D | 134 | 119 | 996 360 | 798 818 | 19,8 % |
| POV | 113 | 101 | 998 373 | 564 981 | 43,4 % |

La reducción describe el trabajo geométrico de este encuadre. La velocidad depende además de la tarjeta gráfica, la CPU, el tamaño de pantalla y la temperatura. No se ha medido un iPhone físico.

## 6. Iterar y perfeccionar

Se repitió la entrada a la nave con las solicitudes de GLB bloqueadas tras la primera partida. Se comprobó también el camino de respaldo con IndexedDB denegado y KTX2 bloqueado. En la enfermería de Aurora y Nexo se desplazó el personaje 0,125 baldosas en cinco pasos y se volvió al origen. Con el tiempo detenido, veinte trazos y una mancha, el aplique permaneció visible, la textura de humedad mantuvo su versión y WebGL devolvió cero errores.

### Transporte de cuerpos y bolsas

En Fragua, antes de la corrección de la [incidencia 7](https://github.com/nastxp/mop-13-turno-de-noche/issues/7), una recogida añadía dos instancias de `bolsa_cuerpo`. Al desplazar al conserje 11 píxeles de simulación sin cambiar la puntería, la copia del suelo giraba 2,06 radianes. Procedía de la imagen auxiliar del jugador que también se procesaba como objeto suelto. Ocultar todas las bolsas habría hecho desaparecer otros cuerpos cercanos.

Ahora el traje sostiene una única carga. La recogida interrumpe la deriva y la suelta conserva la orientación del portador. El anfitrión acepta un solo portador y una sola entrega. La instantánea de red actualiza a la vez la carga y la visibilidad en el suelo. En la prueba local con un invitado por HTTP y el anfitrión por WebSocket, ambos clientes contaron una instancia antes, durante y después de cada traspaso. La prueba individual cubre además el cambio a POV, la ingravidez, el resbalón y el regreso a la fregona.

**Golpe de ariete** puede aparecer desde el segundo 95 fuera de Zen. Hay 36 segundos de presión activa. El hielo concede 40 segundos de margen y la ingravidez detiene la cuenta. El equipo técnico prioriza la tubería. Resolverla suma hasta tres puntos de integridad y protege el cuadro del agua durante 45 segundos. Si se agota el plazo, puede fallar un panel convencional. Una válvula protege al equipo durante un respiro o con la salud o el casco en estado crítico. El generador de gravedad queda excluido.

## 7. Sintetizar y simplificar

El panel de pausa cuenta intervalos entre imágenes 3D enviadas al navegador. Incluye las esperas por una GPU ocupada. Separa las cámaras y excluye las pausas, los menús y el tiempo con la pestaña oculta. Requiere 20 intervalos y utiliza los últimos 240 como máximo. P95 indica cuánto duró como máximo el 95 % de los intervalos. Los saltos por encima de 50 ms se cuentan por separado. Todo permanece en memoria local.

### Repetir las pruebas

Con Node 22, desde la raíz y con Chromium de Playwright instalado o con `CHROMIUM_PATH` configurado, ejecuta los comandos siguientes.

```sh
npm ci
npm run deploy:prepare
node --test tests/adviser.test.mjs tests/world.test.mjs tests/deploy.test.mjs
node --test --test-name-pattern='Hangar ·|WebGL 2 cambia|Sala local con anfitrión|Audio estéreo|Transporte ·|Cooperativo · un cuerpo' tests/game.test.mjs
node scripts/check-deck.mjs
node scripts/check-deck.mjs --fallback
```

Para guardar las dos vistas del motor sin la interfaz, define `MOP_CAPTURES` con una carpeta local. La opción `--gpu` abre Chromium con ventana y la configuración gráfica del equipo. Las pruebas no requieren una clave de OpenAI.

### Si cambia el mapa de materiales

El fichero KTX2 se incluye en el repositorio. Solo hay que regenerarlo al modificar la fuente. Desde `src/gfx/deck/models`, con ImageMagick y Basis Universal 1.16.4, usa un directorio temporal vacío para las ocho capas.

```sh
tmp=$(mktemp -d)
convert grano.webp -crop 512x512 +repage -strip PNG24:"$tmp/layer-%d.png"
basisu -ktx2 -tex_array -tex_type 2darray -linear -normal_map -q 255 -comp_level 2 -mipmap -max_threads 3 -output_file grano.ktx2 "$tmp"/layer-*.png
```

# Beta 7 · El coste de la noche

## Beta 7.2 · Punto de fusión

En **Más modos → Desafíos → Punto de fusión** hay tres sobrecargas en 150 segundos. Cada alerta marca el equipo y los segundos que quedan. Elige la pistola de espuma (2) y apunta al metal caliente. Baja el calor al 15 % o menos en 32 segundos. Para ganar, enfría dos equipos distintos y sobrevive hasta las 06:00. Si el soporte cede, elimina el fuego y mantén E junto al equipo para soldarlo. La soldadura recupera energía y deja un refuerzo visible. El contador solo reconoce intervenciones preventivas.

Los incendios de los demás modos también calientan los equipos. El metal cambia de color y desprende humo antes de romperse. Al cerrar una brecha con espuma, el boquete se estrecha y disminuye la corriente de aire en función del oxígeno y de las puertas bloqueadas. En gravedad cero el humo se dispersa alrededor del foco.

Observa el visor de fauna para ver las fases del salto. En partida, los giros mueven la cola de la rata y el abdomen del Rasgador. Los golpes y aterrizajes afectan a la pose de cada especie. El Glorp se ensancha al comprimirse. La animación conserva las posiciones y colisiones de la simulación.

### Calidad móvil

En móviles táctiles, la calidad automática está activada al empezar el turno. Limita la densidad de la vista 3D, ajusta la resolución del reflejo y utiliza sombras de 1536 × 1536. Tras una caída sostenida de rendimiento, reduce la resolución en dos pasos. Sube de nuevo cuando hay margen suficiente. La interfaz mantiene sus dimensiones CSS. El ajuste se puede desactivar en Opciones. El modo ligero tiene prioridad y prescinde del reflejo.

En Pausa → Rendimiento → Preparar informe local se puede consultar el tamaño real de la escena, el perfil gráfico y el número de ajustes. La medición de referencia con la semilla `SALA` en Chromium táctil simulado, 390 × 644 y densidad 3, dio los siguientes tamaños al entrar en Dormitorios.

| Superficie | Beta 7.1 | Beta 7.2 automática |
| --- | ---: | ---: |
| Escena | 1170 × 1932 | 877 × 1449 |
| Reflejo | 872 × 1440 | 483 × 797 |
| Sombra | 2048 × 2048 | 1536 × 1536 |

El recuento de píxeles sirve para comparar los tamaños de las superficies. La fluidez y el consumo de batería requieren pruebas en dispositivos físicos.

## Cambios de la Beta 7.1

- **Dormitorios.** Los paneles, la estructura y la cubierta superior del muro ocupan alturas distintas. El acabado satinado suaviza el brillo de la franja. El cartel espera a que el traje se haya alejado del umbral antes de volver a su sitio.
- **Movimiento.** El cuerpo acompaña la aceleración y la frenada, la cabeza anticipa los giros y la fregona sigue el movimiento de las manos. Al retroceder se invierte el ciclo de los pasos desde la posición actual.
- **Tripulación.** Si te queda la mitad de la salud o menos, un compañero en condiciones de intervenir puede llamar la atención de una criatura que te persigue. También puede proteger a un tripulante herido o asustado. Necesita verte y tener una ruta libre hasta la criatura. Una carga iniciada ya no se puede desviar. Las intervenciones se registran en el informe de turno.

Para comprobar el borde en móvil, elige Aurora, Cubierta 3D y la semilla `SALA` en Historia. Camina en las dos direcciones frente al cuadro eléctrico y cambia de sentido junto al cartel de Dormitorios. Prueba también el cruce en gravedad cero. La prueba automatizada se ejecuta tras compilar con `node --test --test-name-pattern=Dormitorios tests/game.test.mjs`.

## Una partida de tres minutos

Abre **Más modos → Desafíos → Fatiga del casco**. Localiza la primera fisura, acércate al mamparo y ajusta los pernos. Cierra dos de las tres fisuras y sobrevive hasta el final. Activar el radar con G dentro de la sala concede diez segundos adicionales por fisura. El pulso también atrae a las ratas y a los Rasgadores.

## Una travesía en Historia

Antes de fichar puedes ver el desgaste de la nave, los soportes pendientes y cuántos finales has descubierto. La prioridad de la noche cambia tus recursos y la forma de evaluar la travesía.

| Prioridad | Efecto |
| --- | --- |
| Astillero | Al terminar la noche el equipo de día recupera tres puntos de desgaste en lugar de uno. |
| Rescate | Dispones de un favor más para pedir ayuda a la tripulación. |
| Investigación | Cada conserje dispone de la herramienta de captura con dos cargas adicionales. |

Al completar la noche 10 aparece el primer desenlace. Después se repiten las nueve misiones posteriores al tutorial. Al final de cada ciclo vuelven a contar las reparaciones, los rescates, las bajas y las capturas del ciclo. Una nave con demasiado desgaste o muchas bajas puede necesitar un remolcador a pesar de las capturas o reparaciones realizadas.

Cada nave conserva hasta un 18 % de desgaste y cinco soportes dañados. La confianza de los tripulantes también influye en el siguiente encuentro. El anfitrión guarda el estado de la nave. Los invitados conservan sus propios créditos y progreso personal. Abandonar el turno y los demás modos dejan intacta la bitácora.

## Cómo reaccionar a una emergencia

- **Brecha.** Cierra las puertas para reducir la corriente de aire. Sella la abertura para cortar la succión y permitir que se recupere el oxígeno. El juego aproxima la corriente en cada sala y usa una reserva de oxígeno común para la nave.
- **Incendio.** El aire disponible, la humedad, el combustible y el tipo de sala modifican la propagación. Un soporte recalentado se quema, desprende restos y reduce la potencia. Apaga las llamas y mantén E junto al equipo para soldarlo. Recuperas hasta dos puntos de casco. Las primeras cinco soldaduras tienen una prima de 12 CR cada una.
- **Fauna.** Retirar los residuos evita la formación de nidos. Los animales alimentados pueden criar si tienen oxígeno, gravedad y espacio. Los Rasgadores coordinan sus embestidas. Observa los avisos de cambio de fase de la Reina, el Rey y el Glorp gigante.
- **Tripulación.** Rescatar a alguien aumenta su confianza. Un compañero asustado puede necesitar apoyo y uno agradecido puede tranquilizar a los demás. Evita molestar a quienes podrían ayudarte con una fisura.

El soldador de arco y la especialización de astillero acortan las reparaciones. Brasa de astillero se desbloquea en el nivel 4 y Abisal en el 6.

## Cámara, accesibilidad y rendimiento

En Cubierta 3D el cartel se aparta al cruzar el umbral y el aviso muestra la sala por encima del casco. El equipo se recoge al aproximarse a una pared. Las emergencias pueden modificar brevemente el encuadre. **Reducir efectos** conserva el texto y suprime ese movimiento.

**Opciones → Modo ligero** aplica desde el turno siguiente un límite de resolución, sombras de menor tamaño y una cubierta sin reflejo en tiempo real. El texto y los controles conservan su escala. En **Pausa → Rendimiento** puedes consultar cada cámara y generar un informe local. La memoria de JavaScript solo aparece en navegadores compatibles. La temperatura del equipo requiere una medición externa.

## Conexión y distribución

Las salas web aceptan hasta cuatro personas. Tras detectar un corte durante un turno, el servidor conserva el puesto durante 25 segundos. El cliente realiza hasta cuatro intentos automáticos, recupera el estado del anfitrión y descarta las pulsaciones antiguas. Mantén abierta la pestaña. Cerrar la partida, reiniciar el servidor o recargar la página puede interrumpir la sesión.

- `npm run deploy:prepare` genera el paquete Node de la carpeta `deploy` y comprueba la entrada de Express. `npm run check:online` contrasta la versión publicada y el servidor de salas.
- `npm run build:offline` crea `dist-offline/MOP-13-Beta7.2.html`. Ábrelo en un navegador de escritorio con WebGL 2. Incluye modelos, texturas, fuentes y motor. Solo permite jugar en solitario. El guardado depende del almacenamiento local que permita el navegador.
- La [guía de Windows](../desktop/README.md) explica el paquete portátil y el ensayo de Steam. Para publicar en Steam hacen falta el App ID real y el Depot ID de Windows.

## Pruebas que conviene repetir antes del lanzamiento

1. Juega un turno completo en móviles y tarjetas gráficas físicas, con y sin el modo ligero. Registra FPS y P95 en las dos cámaras, consumo de memoria y temperatura del equipo.
2. Prueba voz, latencia y reconexión entre cuatro equipos en redes distintas. Comprueba el informe final si el corte coincide con el cierre del turno.
3. Ejecuta la versión portátil en Windows y completa el ensayo con dos cuentas de Steam autorizadas. Comprueba invitaciones, logros y perfiles.

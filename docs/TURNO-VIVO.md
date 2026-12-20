# MOP-13 · Turno vivo

## Una ruta para estrenar la beta 6

1. Elige Aurora y escribe **ECO13** en la semilla. Entra en Historia. Elige **Filtro** y ficha. El juego funciona con la casilla de piloto vacía.
2. Mira el mapa. El indicador verde señala la primera sala. En el marco de su puerta hay un receptor con cinco barras. Dentro suena un aviso y el reloj muestra **ECO**. Toca el reloj, pulsa **G** o usa la derecha de la cruceta del mando.
3. Sigue el nuevo aviso hasta la sala de enfrente. El radar se recarga en nueve segundos. Al completar el rastreo, puedes leer la grabación en el mapa.
4. Mientras te desplazas, retira suciedad en tres salas distintas. Al cumplir el pacto ganas un favor para el equipo. Sigue trabajando hasta el fin del turno para guardar la mejora y la cinta.
5. En el siguiente turno de esa nave ya podrás elegir **Doble núcleo**. Consulta el pasaporte desde Mi conserje para releer las grabaciones. Cada nave tiene su propia historia de tres fragmentos.

En Zen e Infinito también cuenta fichar la salida después de trabajar o recuperar una grabación. Si abandonas una guardia con reloj, caes o pierdes la nave, la mejora del módulo y la cinta quedan pendientes. Cumplir un pacto garantiza la señal en el siguiente turno elegible de esa nave mientras queden cintas. También hay señales inesperadas en otras semillas.

## Decisiones que cambian la ruta

| Módulo | Qué hacer | Efecto según nivel I, II o III |
|---|---|---|
| Turbina | Une dos parejas de puertas | +12 %, +15 % o +18 % de alcance |
| Filtro | Retira suciedad válida en tres salas | 20 %, 25 % o 30 % menos de llenado |
| Doble núcleo | Une una pareja y limpia en tres salas | +7 %, +9 % o +11 % de alcance y 12 %, 15 % o 18 % menos de llenado |

Doble núcleo también se desbloquea completando los dos primeros pactos en turnos distintos de la misma nave. Solo se equipa un módulo. Sus efectos se combinan con el Turbo y el Agarre temporales. Las huellas y el agua que generas durante la partida quedan fuera del progreso. La Guardia diaria mantiene el equipamiento fijo, sin estas ayudas, pistas ni consultas externas.

El anfitrión elige el pacto, simula la nave y confirma las acciones. Los invitados pueden rastrear. Cada perfil guarda su propia progresión. Una cinta posterior a la que busca tu perfil se puede leer con el equipo durante el turno. Para guardarla, tu archivo debe haber llegado a ese capítulo.

## Cómo se comporta la nave

- La médica puede acercarse con un botiquín si estás herido. Ingeniería y los robots pueden aligerar un depósito lleno. El cocinero o un conocido pueden ofrecer café al jugador local agotado. Quédate cerca y deja el camino libre. La ayuda exige llegar al conserje.
- Si reanimas personalmente a alguien y completas el turno, el juego recuerda hasta doce contactos. Cuando vuelve a aparecer ese puesto, puede regresar quien te conoce. Su confianza mejora y las ayudas son más eficaces. Después de un resbalón, un testigo cercano puede comentar lo que vio.
- La tripulación advierte del peligro y puede dar pistas sobre puertas a medio activar. Las plagas ven trampas cercanas y reaccionan a herramientas repetidas. Algunos cazadores intentan rodearte. Cambia el ángulo y aprovecha su tiempo de recuperación. No pueden atravesar paredes ni ejecutar estas maniobras sin gravedad.
- Tras los primeros 45 segundos, el director considera el trabajo reciente, la salud mínima, el casco y las amenazas. Un respiro reduce las emergencias aleatorias graves. No cancela los incidentes de la historia ni elimina enemigos. Zen mantiene la calma.
- El mapa reúne el pacto, el ritmo, el último aviso y las ayudas recibidas. El informe muestra el resultado del pacto. El perfil se conserva en el dispositivo.

## Piloto privado opcional

La simulación local decide qué acciones son posibles. Si hay dos o más opciones y ninguna intervención es prioritaria, el anfitrión puede consultar al servidor. Solo se envían cantidades del juego, roles, sala, distancia y acciones permitidas. No se incluyen nombres, chat, voz, archivos de progreso, identificadores de plataforma ni la semilla. El pase se comprueba en el servidor y se excluye de la petición a OpenAI. El servidor usa la [API Responses](https://developers.openai.com/api/docs/guides/structured-outputs) con `store: false`. Consulta las condiciones de tratamiento aplicables a tu cuenta antes de habilitar el servicio.

La respuesta se limita a elegir una opción y el tono de una frase del juego. No se admiten diálogos libres, instrucciones de movimiento arbitrarias, daño, créditos ni escritura del perfil. El anfitrión vuelve a comprobar actor, objetivo, acción, sala y vigencia. Si la situación cambia, descarta la orden. El reloj de la partida no espera a la red.

La prueba funciona en la web y la beta portátil con servidor Node disponible. La integración nativa de Steam mantiene el piloto externo deshabilitado. Antes de incorporarlo a otra edición hay que revisar el tratamiento de datos, el consumo y la [encuesta de contenido de Steam](https://partner.steamgames.com/doc/gettingstarted/contentsurvey).

### Configuración del operador

La instalación de Hostinger dispone de una invitación privada declarada en `deploy/pilot.json` para su origen HTTPS. Usa un pase aleatorio entregado fuera del repositorio y un máximo de 25 intentos por despliegue, compartidos entre procesos que usan el mismo almacenamiento. La [guía del servidor](../deploy/README.md#acceso-privado-del-sitio) explica cómo revocar o sustituir este pase. La clave del proveedor siempre permanece en el entorno del servidor.

| Variable de entorno de Node | Uso |
|---|---|
| `OPENAI_API_KEY` | Clave de un proyecto dedicado. Solo en el servidor |
| `MOP_AI_PILOT` | Sustituye la invitación con un pase privado aleatorio de 16 a 96 caracteres, distinto de la clave. Distribuir solo entre probadores |
| `MOP_AI_CALLS` | 0 desactiva el servicio. Con pase del entorno se requieren de 1 a 500 intentos por proceso. Con invitación puede reducir su límite |
| `MOP_AI_MODEL` | [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna) por defecto en el piloto o [gpt-6.1-terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) |

Sin todas las condiciones obligatorias, la ruta devuelve 503 y la simulación sigue en local. No uses variables VITE, archivos de la web o mensajes del juego para distribuir claves. Configura límites de gasto en la cuenta del proveedor y una cuota compartida persistente antes de plantear un servicio público. Los reintentos, los reinicios y las réplicas pueden generar cargos adicionales. Un pase compartido solo sirve para un grupo privado de confianza.

El anfitrión introduce exclusivamente su pase al fichar. Se permiten hasta ocho solicitudes por turno, separadas al menos 35 segundos de simulación. El proceso acepta una a la vez, con cinco segundos de separación y 4096 bytes de entrada como máximo. Los plazos son 1,9 s en servidor y 2,4 s en cliente. Dos fallos cierran la asistencia del turno. Ciertos errores de acceso o de cuota la cierran antes. Para apagar el piloto retira las variables y reinicia el proceso.

## Comprobaciones

Ejecuta `npm ci` y `npm test` con Chromium disponible para Playwright. Puedes indicar su ruta con `CHROMIUM_PATH`. Las pruebas usan dobles del proveedor y un servidor local. Para preparar Hostinger, sigue la [guía del servidor](../deploy/README.md). Comprueba de forma independiente la portada, `/healthz`, `/mp/ice`, una conexión de sala y `/slides/`. Una portada accesible por sí sola no acredita que el servidor esté operativo.

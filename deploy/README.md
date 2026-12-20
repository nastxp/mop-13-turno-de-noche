# MOP-13 · Guía de despliegue en Hostinger (Node.js)

> Volver al [README principal](../README.md).

## Opción A · Hostinger conectado a GitHub

La carpeta `deploy/` se puede publicar sola. Incluye la versión compilada de MOP-13, las salas cooperativas de hasta cuatro jugadores, el piloto opcional y la presentación. Su único paquete npm directo es Express. Vite y el código fuente del cliente quedan fuera de esta instalación.

| Ajuste en hPanel | Valor |
|---|---|
| Preajuste y ejecución | Express · Node.js 22.x |
| Rama y directorio raíz | `main` · `deploy` |
| Gestor de paquetes | npm |
| Comando de compilación | `npm run build` |
| Archivo de entrada | `server.js` |

Selecciona el proyecto de servidor Express en hPanel y deja activo el despliegue automático de Git. La entrada es relativa al directorio seleccionado. `dist/` contiene únicamente el juego para el navegador. El proceso de Node necesita el paquete completo.

La compilación comprueba la sintaxis de la entrada, la instalación de Express y las sumas de comprobación de `release.json`. Escribe la versión en `dist/mop-version.json` y la imprime junto a **Express preparado**. No abre puertos ni utiliza la red durante la verificación. Solo el entorno de ejecución se encarga de servir la aplicación en el puerto asignado por la plataforma.

Para reproducir el despliegue en una copia limpia de esta carpeta usa `npm ci --omit=dev`, `npm run build` y `npm start`. Con `npm test` también se comprueban en un puerto local la portada, el estado, el control de acceso al piloto y las sesiones. Las pruebas utilizan datos ficticios. Evita usar `npm test` como comando de compilación de hPanel.

Con directorio raíz `./`, `npm run build` recompila el cliente y también comprueba Express. La opción `npm run hostinger` usa el cliente compilado y evita instalar las herramientas de desarrollo. Ambos modos usan la entrada `server.js`.

Para generar otra versión ejecuta `npm ci` y `npm run deploy:prepare` en la **raíz del repositorio**. Publica los cambios de `deploy/dist/`, `deploy/slides/` y `deploy/release.json` junto con los fuentes. Para subir un ZIP incluye el contenido completo de `deploy/` sin credenciales ni dependencias locales. Selecciona la carpeta que contiene `server.js` como raíz del ZIP.

### Comprobación tras publicar

Desde la misma revisión de Git, ejecuta `npm run check:online` para comprobar el dominio del juego, o `npm run check:online -- https://tu-dominio.example` para otra instalación. Deben coincidir el identificador del cliente y la cabecera `X-MOP-Build` de `/healthz`. La prueba también comprueba que `/mp/ice` entregue JSON. No necesita claves ni crea partidas.

- Si el registro indica `Cannot find module` para `hbuilds/current/nodejs/server.js`, comprueba si el archivo existe en esa ruta de la implementación activa. Un 503 HTML con esa excepción ocurre antes de que arranque el juego en Node. Comprueba en hPanel la rama, la raíz, el archivo de entrada y que la aplicación tenga ejecución de servidor.
- Si el registro confirma **Express preparado** y el dominio da un 503 HTML con `Cannot find module`, revisa en la implementación activa que Hostinger haya colocado la entrada en `hbuilds/current/nodejs/server.js`. Si solo hay registros y `tmp/`, comunica a soporte el identificador de la implementación, la rama, la raíz y el error. El contenido de la versión activa se sustituye en cada despliegue.
- Abre la portada y empieza una partida. Los enlaces antiguos a `/dist/` conservan el código de sala.
- `/healthz` responde `ok · salas 0` cuando el juego está disponible y no hay salas abiertas. Si la respuesta contiene `Faltan archivos del juego`, Node arrancó pero no pudo leer los recursos de inicio.
- Comprueba que `/mp/ice` devuelve JSON y crea una sala desde dos dispositivos. Si WebSocket falla, el juego admite sondeo HTTP.
- Abre `/slides/` para comprobar la presentación.

### Piloto opcional de IA

El juego y las salas siguen funcionando si `/mp/adviser` está desactivado. En ese caso la ruta responde 503 y el proceso de Node escribe **Piloto IA desactivado** en el registro privado de inicio. El mensaje indica las variables que hay que revisar, sin mostrar valores.

En hPanel, guarda `OPENAI_API_KEY` en **Variables de entorno** del sitio y aplica los cambios. Reinicia el proceso para leer el nuevo valor. En Node 22, si Hostinger conserva la configuración en el archivo privado `.env` de la aplicación activa, el servidor solo lee los cuatro nombres de configuración del piloto. Las variables del proceso tienen prioridad. La compilación no copia claves. No pongas un archivo de configuración en `public_html`, `dist` ni en Git.

### Acceso privado del sitio

La invitación de `pilot.json` está limitada al dominio indicado, con `OPENAI_API_KEY` en el entorno. El fichero solo contiene el origen, la huella SHA-256 de un pase aleatorio de 256 bits y un máximo de 25 intentos por despliegue. El pase se entrega en privado. La web y el repositorio no lo incluyen. Al agotarse el cupo se conserva la simulación local. Cada reserva se registra en un archivo vacío de `.mop-quota/`, fuera del directorio estático. Compartir la carpeta entre procesos conserva el límite al reiniciar. Cada nuevo despliegue puede renovar el cupo. Las llamadas a OpenAI pueden generar cargos.

- Abre Historia y despliega **Piloto privado de IA**. Introduce el pase del juego en **Pase de prueba**. Si has definido `MOP_AI_PILOT` en hPanel, usa ese pase. Deja el campo vacío para jugar en local.
- **Comprobar pase** valida la configuración del servidor antes de fichar. No consulta a OpenAI ni consume el cupo. Un pase válido permite mostrar si falta `OPENAI_API_KEY` en el servidor. La primera decisión aceptada durante el turno se indica en el mapa con **IA asistida**.
- Para desactivar el servicio, fija `MOP_AI_CALLS=0` y reinicia el proceso. Para revocar la invitación en el código, sustituye el contenido de `pilot.json` por `null`, guarda el cambio y publica la nueva versión. Revócala antes de reutilizar esta distribución para otros proyectos.
- Para cambiar de pase, define en el servidor `MOP_AI_PILOT` con un valor privado aleatorio de 16 a 96 caracteres distinto de la clave y `MOP_AI_CALLS` con un límite de 1 a 500 por proceso. El pase del entorno sustituye por completo a la invitación. Si eliminas la variable de pase, se vuelve a aplicar la política de `pilot.json` mientras esté activa.
- El modelo predeterminado es `gpt-6-luna`. Para elegir otro modelo admitido configura `MOP_AI_MODEL` como `gpt-6.1-terra`. Conserva la clave de OpenAI en el entorno privado de Node. Nunca la introduzcas en el juego, en un archivo de despliegue o en una variable de Vite.

## Opción B · VPS de Hostinger (Ubuntu)

```bash
# 1) Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs unzip

# 2) Sube y descomprime el paquete
mkdir -p /var/www/mop13 && cd /var/www/mop13
unzip ~/mop13-hostinger.zip
npm ci --omit=dev
npm run build

# 3) Arranca con PM2 (se reinicia solo y sobrevive a reinicios del VPS)
sudo npm install -g pm2
PORT=3000 pm2 start server.js --name mop13
pm2 save && pm2 startup
```

Después, apunta tu dominio con un proxy inverso (Nginx) hacia `http://127.0.0.1:3000`.
Las cabeceras `Upgrade` y `Connection` son **imprescindibles** para el WebSocket del multijugador:

```nginx
server {
  server_name tu-dominio.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 120s;   # el servidor envía un ping cada 25 s
  }
}
```

Con HTTPS (`certbot --nginx`) no hay que cambiar nada más: el juego usa `wss://` automáticamente.

## Multijugador cooperativo

1. En el menú, pulsa **Multijugador cooperativo → Crear sala**. Aparece un **código de 5 caracteres** y el botón **Copiar enlace**.
2. Los demás abren el enlace (`https://tu-dominio/?sala=CODIGO`) o escriben el código en **Unirse**.
3. El anfitrión elige el modo (Historia, Infinito, Zen o Caos) y pulsa **Empezar**. Quien entre más tarde aparece directamente en la nave.

Cómo funciona:
- El **anfitrión** simula la nave entera (tripulación, criaturas, incendios, suciedad…). Su ordenador hace el trabajo pesado.
- Cada invitado mueve a su conserje en su pantalla y el anfitrión aplica sus herramientas: la suciedad que friega uno desaparece para todos.
- Si un conserje cae, Recursos Humanos envía un repuesto a los 10 s. El turno no termina.
- Al acabar, todos reciben el mismo informe y cada uno cobra créditos y experiencia en su propia partida guardada.
- Si el anfitrión se va, la sala se cierra y los invitados vuelven al menú.
- El servidor no guarda nada: las salas viven en memoria y desaparecen al reiniciar la aplicación.
- Cambiar de ventana o de pestaña **no pausa** la partida (la nave es de todos). Si el anfitrión deja su pestaña
  en segundo plano, la simulación sigue avanzando para los demás.

## Chat de voz

En la sala de espera (y en la pausa) hay un panel **VOZ** con el botón **Activar micrófono**:

- El navegador pide permiso para el micrófono la primera vez. **Solo funciona en HTTPS** (o en `localhost`): activa el
  certificado SSL del dominio en hPanel.
- **Modos:** *micrófono abierto* (la tecla **V** silencia y vuelve a activar) o *pulsar V para hablar*. En móvil, el
  botón del micrófono del HUD hace lo mismo.
- **Voz por proximidad** (opcional): a quien está lejos en la nave se le oye más bajo.
- Quien no tenga micrófono, o deniegue el permiso, entra igualmente y solo escucha.
- Mientras alguien habla, su nombre se ilumina en verde sobre su conserje y en la lista de la sala.

El audio va **directamente entre los navegadores** (WebRTC). El servidor del juego solo reenvía la señalización y
nunca recibe ni guarda la voz. Para encontrar el camino entre redes se usan los servidores STUN públicos de Google.

### Redes que bloquean la conexión directa (opcional: servidor TURN)

En algunas redes muy cerradas (algunas empresas o redes móviles) la conexión directa falla y el panel lo avisa con
«sin conexión». Para esos casos se puede añadir un servidor **TURN** (propio, por ejemplo coturn, o contratado) con
variables de entorno de la aplicación (en hPanel: *Variables de entorno* de la app Node.js; en un VPS: delante de `pm2 start`):

| Variable | Ejemplo |
|---|---|
| `TURN_URLS` | `turn:turn.tu-dominio.com:3478,turns:turn.tu-dominio.com:5349` |
| `TURN_USER` | `mop13` |
| `TURN_PASS` | `una-contraseña-larga` |
| `STUN_URLS` | (opcional) sustituye a los STUN de Google |

Puedes comprobar la configuración que reciben los navegadores en `https://tu-dominio/mp/ice`.

## Probar en tu ordenador

```bash
npm start
# abre http://localhost:3000
```

## Notas

- El juego incluye Barlow y Chakra Petch en sus recursos locales.
- Las partidas se guardan en el navegador del jugador (`localStorage`); el servidor no guarda nada.
- Actualiza la carpeta de publicación completa, verifica los archivos con `npm run build` y reinicia el proceso.
- Reiniciar la aplicación cierra las salas abiertas: los jugadores tendrán que crear una nueva.
- La versión publicada como página estática (artifact) no tiene servidor, así que en ella el multijugador aparece desactivado.

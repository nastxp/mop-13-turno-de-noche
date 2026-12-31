const { app, BrowserWindow, Menu, protocol, session, dialog, ipcMain } = require('electron');
const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');
const runtime = require('./runtime.json');
const { openProfile } = require('./profile.cjs');
const { ws, relay } = require('./relay.cjs').createRelay(runtime.server);
const files = require('./files.json');

// Un origen estable para guardar el progreso sin abrir un puerto ni cargar el sitio público.
const host = 'mop://game';
const entry = host + '/index.html';
const paths = new Map(files.map((file) => [host + '/' + file, join(__dirname, 'game', file)]));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const policy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  `connect-src 'self' data: blob: ${ws}`,
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mop',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

const { steamRoom, lobbyArg } = require('./steam.cjs');
let win, steam, binding;
async function start() {
  const api = binding?.init();
  const profile = openProfile(app.getPath('appData'), runtime, () => api);
  if (api) {
    steam = steamRoom(api, binding.SteamCallback, (message) => {
      if (win && !win.isDestroyed() && win.webContents.getURL() === entry)
        win.webContents.send('steam:message', message);
    });
    steam.remember(lobbyArg(process.argv));
    const pump = setInterval(steam.tick, 16);
    app.once('before-quit', () => {
      clearInterval(pump);
      steam.close();
    });
  }
  const ownWindow = (contents) => contents === win?.webContents && !!contents && contents.getURL() === entry;
  const trusted = (event) => ownWindow(event.sender) && event.senderFrame === event.sender.mainFrame;
  ipcMain.on('steam:message', (event, msg) => {
    if (trusted(event)) steam?.handle(msg);
  });
  ipcMain.on('steam:invited', (event) => {
    event.returnValue = trusted(event) && !!steam?.hasInvitation();
  });
  ipcMain.on('profile:load', (event) => {
    event.returnValue = trusted(event) ? { server: runtime.server, ...profile.load() } : null;
  });
  ipcMain.on('profile:save', (event, text) => {
    try {
      event.returnValue = trusted(event) && profile.save(text);
    } catch {
      event.returnValue = false;
    }
  });
  Menu.setApplicationMenu(null);
  protocol.handle('mop', async (request) => {
    if (runtime.appId !== null && request.url === host + '/mp/adviser') return new Response(null, { status: 403 });
    if (request.url.startsWith(host + '/mp/')) return relay(request);
    const file = paths.get(request.url);
    if (request.method !== 'GET' || !file) return new Response('No disponible', { status: 404 });
    const headers = {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
    };
    return new Response(await readFile(file), { headers });
  });
  const allow = (contents, key) => ownWindow(contents) && (key === 'pointerLock' || key === 'fullscreen');
  let micAllowed = false;
  session.defaultSession.setPermissionRequestHandler((contents, key, reply, details) => {
    if (key !== 'media') return reply(allow(contents, key));
    if (
      !ownWindow(contents) ||
      !details.isMainFrame ||
      details.mediaTypes?.length !== 1 ||
      details.mediaTypes[0] !== 'audio'
    )
      return reply(false);
    if (micAllowed) return reply(true);
    dialog
      .showMessageBox(win, {
        type: 'question',
        buttons: ['Cancelar', 'Permitir esta sesión'],
        cancelId: 0,
        defaultId: 0,
        title: 'MOP-13 · Chat de voz',
        message: '¿Permitir el micrófono para hablar con la tripulación?',
        detail: 'Puedes seguir jugando sin activar el micrófono.',
      })
      .then(
        ({ response }) => {
          micAllowed = response === 1 && ownWindow(contents);
          reply(micAllowed);
        },
        () => reply(false),
      );
  });
  session.defaultSession.setPermissionCheckHandler(
    (contents, key, _origin, details) =>
      allow(contents, key) || (key === 'media' && ownWindow(contents) && micAllowed && details.mediaType === 'audio'),
  );
  win = new BrowserWindow({
    title: 'MOP-13 · Turno de noche',
    icon: join(__dirname, 'icon.png'),
    width: 1440,
    height: 900,
    minWidth: 854,
    minHeight: 480,
    backgroundColor: '#06101c',
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  win.once('ready-to-show', () => win.show());
  await win.loadURL(entry);
}
function launch() {
  if (runtime.staging) throw Error('Ensayo sin identificadores de Steamworks. Utiliza la beta portátil.');
  if (runtime.appId !== null) {
    if (
      !Number.isSafeInteger(runtime.appId) ||
      runtime.appId <= 0 ||
      runtime.appId > 0xffffffff ||
      runtime.appId === 480
    )
      throw Error('App ID de MOP-13 inválido.');
    binding = require('steamworks.js');
    if (binding.restartAppIfNecessary(runtime.appId)) {
      app.quit();
      return;
    }
    binding.electronEnableSteamOverlay(true);
  }
  app.setAppUserModelId?.('MOP13.TurnoDeNoche');
  app.on('second-instance', (_e, argv) => {
    steam?.remember(lobbyArg(argv));
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      dialog.showErrorBox(
        'MOP-13',
        'No se pudo iniciar el juego. Comprueba que has extraído la carpeta completa.\n' + error.message,
      );
      app.quit();
    });
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  try {
    launch();
  } catch (e) {
    dialog.showErrorBox('MOP-13', 'Inicia el juego desde Steam y comprueba la instalación.\n' + e.message);
    app.quit();
  }

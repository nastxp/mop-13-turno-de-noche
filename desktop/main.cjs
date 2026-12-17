const { app, BrowserWindow, Menu, protocol, session, dialog } = require('electron');
const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');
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
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "connect-src 'self' data: blob:",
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

let win;
async function start() {
  Menu.setApplicationMenu(null);
  protocol.handle('mop', async (request) => {
    const file = paths.get(request.url);
    if (request.method !== 'GET' || !file) return new Response('No disponible', { status: 404 });
    const headers = {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
    };
    return new Response(await readFile(file), { headers });
  });
  const allow = (contents, key) =>
    contents === win?.webContents && contents?.getURL() === entry && (key === 'pointerLock' || key === 'fullscreen');
  session.defaultSession.setPermissionRequestHandler((contents, key, reply) => reply(allow(contents, key)));
  session.defaultSession.setPermissionCheckHandler(allow);
  win = new BrowserWindow({
    title: 'MOP-13 · Turno de noche',
    width: 1440,
    height: 900,
    minWidth: 854,
    minHeight: 480,
    backgroundColor: '#06101c',
    show: false,
    webPreferences: {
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
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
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

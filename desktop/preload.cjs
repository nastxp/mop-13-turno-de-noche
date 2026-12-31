const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame && location.href === 'mop://game/index.html') {
  const initial = ipcRenderer.sendSync('profile:load');
  contextBridge.exposeInMainWorld('mopDesktop', {
    server: initial.server,
    local: initial.local,
    steam: initial.local
      ? undefined
      : {
          invited: () => ipcRenderer.sendSync('steam:invited'),
          send: (msg) => ipcRenderer.send('steam:message', msg),
          listen(callback) {
            const listener = (_event, message) => callback(message);
            ipcRenderer.on('steam:message', listener);
            return () => ipcRenderer.removeListener('steam:message', listener);
          },
        },
    read: () => ipcRenderer.sendSync('profile:load').data,
    write: (text) => ipcRenderer.sendSync('profile:save', text),
  });
}

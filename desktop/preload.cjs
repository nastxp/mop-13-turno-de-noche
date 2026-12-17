const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame && location.href === 'mop://game/index.html') {
  const initial = ipcRenderer.sendSync('profile:load');
  contextBridge.exposeInMainWorld('mopDesktop', {
    server: initial.server,
    local: initial.local,
    read: () => ipcRenderer.sendSync('profile:load').data,
    write: (text) => ipcRenderer.sendSync('profile:save', text),
  });
}

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('intakeStore', {
  load: () => ipcRenderer.invoke('intake-store:load'),
  save: (data) => ipcRenderer.invoke('intake-store:save', data),
});

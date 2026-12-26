const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('malhivaDesktop', Object.freeze({
  openProject: () => ipcRenderer.invoke('malhiva:project:open'),
  saveProject: (payload) => ipcRenderer.invoke('malhiva:project:save', payload),
  saveExport: (payload) => ipcRenderer.invoke('malhiva:export:save', payload),
}));

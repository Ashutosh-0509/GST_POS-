const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronBridge', {
  isElectron: true,
  platform: process.platform,
  print: () => ipcRenderer.invoke('print-silent'),
});

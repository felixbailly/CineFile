const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cinefileApp', { kind: 'desktop', shell: process.argv.find(a => a.startsWith('--shell='))?.slice(8) || '1.0.0', update: () => ipcRenderer.invoke('update'), print: o => ipcRenderer.invoke('print', { wide: !!o?.wide }), ready: () => ipcRenderer.send('ready') });

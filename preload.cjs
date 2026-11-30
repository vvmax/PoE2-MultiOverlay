const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('overlay', {
  desktop: true,
  clipboard: () => ipcRenderer.invoke('clipboard-read'),
  copy: text => ipcRenderer.invoke('clipboard-write', text),
  open: url => ipcRenderer.invoke('open-link', url),
  chooseLog: () => ipcRenderer.invoke('choose-log'),
  configure: settings => ipcRenderer.invoke('configure', settings),
  hud: model => ipcRenderer.send('hud', model),
  preview: view => ipcRenderer.send('preview', view),
  editHUD: edit => ipcRenderer.send('edit-hud', edit),
  size: height => ipcRenderer.send('panel-size', height),
  hide: () => ipcRenderer.send('hide'),
  onView: callback => ipcRenderer.on('view', (_, data) => callback(data)),
  onHud: callback => ipcRenderer.on('hud', (_, data) => callback(data))
})

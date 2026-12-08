/**
 * Exposes a minimal, safe API to the renderer (contextIsolation + sandbox).
 * window.dawnHost lets the UI start/stop the in-app multiplayer server.
 */
import { contextBridge, ipcRenderer } from 'electron'
import { quasarRuntime } from '#q-app/electron/preload'

contextBridge.exposeInMainWorld('quasarRuntime', quasarRuntime)

contextBridge.exposeInMainWorld('dawnHost', {
  isElectron: true,
  start: opts => ipcRenderer.invoke('host:start', opts),
  stop: () => ipcRenderer.invoke('host:stop'),
  status: () => ipcRenderer.invoke('host:status'),
  openPlayerTest: () => ipcRenderer.invoke('host:openPlayerTest'),
  saveInfo: () => ipcRenderer.invoke('host:saveInfo'),
  startTunnel: () => ipcRenderer.invoke('tunnel:start'),
  stopTunnel: () => ipcRenderer.invoke('tunnel:stop'),
  listSlots: () => ipcRenderer.invoke('slots:list'),
  saveSlot: name => ipcRenderer.invoke('slots:save', { name }),
  loadSlot: file => ipcRenderer.invoke('slots:load', { file }),
  deleteSlot: file => ipcRenderer.invoke('slots:delete', { file }),
  /** subscribe to tunnel progress ({stage, percent}); returns an unsubscribe function */
  onTunnelProgress: cb => {
    const listener = (_e, p) => cb(p)
    ipcRenderer.on('tunnel:progress', listener)
    return () => ipcRenderer.removeListener('tunnel:progress', listener)
  }
})

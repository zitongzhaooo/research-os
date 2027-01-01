import { contextBridge, ipcRenderer } from 'electron';
import type { Bridge, Situation } from '../shared/contracts';

const api: Bridge = {
  snapshot: () => ipcRenderer.invoke('workspace:read'),
  act: (request) => ipcRenderer.invoke('workspace:act', request),
  onChange(fn) {
    const handle = (_: unknown, s: Situation) => fn(s);
    ipcRenderer.on('workspace:changed', handle);
    return () => ipcRenderer.removeListener('workspace:changed', handle);
  },
};
contextBridge.exposeInMainWorld('research', api);

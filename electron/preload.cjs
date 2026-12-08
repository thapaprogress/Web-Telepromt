'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cueglassDesktop', {
  isDesktop: true,
  platform: process.platform,
  getStealthState: () => ipcRenderer.invoke('cueglass:get-stealth-state'),
  setWindowMode: (mode, preset) =>
    ipcRenderer.invoke('cueglass:set-window-mode', mode, preset),
  setCaptureProtection: (enabled) =>
    ipcRenderer.invoke('cueglass:set-capture-protection', enabled),
  setHideFromTaskbar: (hidden) =>
    ipcRenderer.invoke('cueglass:set-hide-taskbar', hidden),
  setClickThroughGhost: (enabled) =>
    ipcRenderer.invoke('cueglass:set-click-through', enabled),
  setTemporaryMouseCapture: (capture) =>
    ipcRenderer.send('cueglass:temp-mouse-capture', Boolean(capture)),
  setOverlayOpacity: (opacityPercent) =>
    ipcRenderer.invoke('cueglass:set-overlay-opacity', opacityPercent),
  snapOverlayToWebcam: (preset) =>
    ipcRenderer.invoke('cueglass:snap-overlay', preset),
  togglePanicHide: () => ipcRenderer.invoke('cueglass:toggle-panic-hide'),
  minimizeWindow: () => ipcRenderer.invoke('cueglass:window-minimize'),
  toggleMaximizeWindow: () =>
    ipcRenderer.invoke('cueglass:window-toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('cueglass:window-close'),
  openMonitorWindow: (queryAndHash) =>
    ipcRenderer.invoke('cueglass:open-monitor-window', queryAndHash),
  loadStudioDiskBackup: () => ipcRenderer.invoke('cueglass:load-disk-backup'),
  saveStudioDiskBackup: (json) =>
    ipcRenderer.invoke('cueglass:save-disk-backup', json),
  getBundledVoskModelUrl: () =>
    ipcRenderer.invoke('cueglass:get-bundled-vosk-url'),
  onGlobalShortcut: (listener) => {
    const handler = (_event, action) => listener(action);
    ipcRenderer.on('cueglass:global-shortcut', handler);
    return () => ipcRenderer.removeListener('cueglass:global-shortcut', handler);
  },
  onStealthStateChanged: (listener) => {
    const handler = (_event, state) => listener(state);
    ipcRenderer.on('cueglass:stealth-state-changed', handler);
    return () =>
      ipcRenderer.removeListener('cueglass:stealth-state-changed', handler);
  },
  onMeetingAppDetected: (listener) => {
    const handler = (_event, appName) => listener(appName);
    ipcRenderer.on('cueglass:meeting-app-detected', handler);
    return () =>
      ipcRenderer.removeListener('cueglass:meeting-app-detected', handler);
  },
});

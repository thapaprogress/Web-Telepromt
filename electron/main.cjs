'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  screen,
} = require('electron');
const { exec } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const isDev = !app.isPackaged;
const DEV_SERVER_URL = process.env.CUEGLASS_DEV_URL || 'http://127.0.0.1:3000';

let mainWindow = null;
let monitorWindow = null;
let tray = null;
let localServer = null;
let localBaseUrl = DEV_SERVER_URL;
let meetingPollTimer = null;
let isQuitting = false;
let lastStudioBounds = { width: 1280, height: 820 };

const stealthState = {
  isDesktop: true,
  platform: process.platform,
  windowMode: 'studio',
  captureProtection: true,
  hideFromTaskbar: true,
  clickThroughGhost: false,
  overlayOpacity: 88,
  webcamPreset: 'top-center',
  isHidden: false,
  detectedMeetingApp: null,
  globalShortcutsRegistered: false,
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.tgz': 'application/gzip',
  '.tar': 'application/x-tar',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function getModelsDirectory() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'models');
  }
  return path.join(__dirname, '..', 'public', 'models');
}

function getStudioDataPath() {
  const dir = path.join(app.getPath('appData'), 'CueGlass');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, 'studio-data.json');
}

function startLocalStaticServer() {
  return new Promise((resolve) => {
    if (isDev) {
      localBaseUrl = DEV_SERVER_URL;
      resolve(localBaseUrl);
      return;
    }

    const distDir = path.join(__dirname, '..', 'dist');
    const modelsDir = getModelsDirectory();

    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        const pathname = decodeURIComponent(reqUrl.pathname);

        let filePath = null;
        if (pathname.startsWith('/local-models/')) {
          const rel = path
            .normalize(pathname.replace(/^\/local-models\//, ''))
            .replace(/^(\.\.(\/|\\|$))+/, '');
          const candidate = path.join(modelsDir, rel);
          if (candidate.startsWith(modelsDir) && fs.existsSync(candidate)) {
            filePath = candidate;
          }
        } else {
          const rel = path
            .normalize(pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''))
            .replace(/^(\.\.(\/|\\|$))+/, '');
          const candidate = path.join(distDir, rel);
          if (
            candidate.startsWith(distDir) &&
            fs.existsSync(candidate) &&
            fs.statSync(candidate).isFile()
          ) {
            filePath = candidate;
          } else {
            filePath = path.join(distDir, 'index.html');
          }
        }

        if (!filePath || !fs.existsSync(filePath)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'credentialless',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Internal server error');
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3000;
      localServer = server;
      localBaseUrl = `http://127.0.0.1:${port}`;
      resolve(localBaseUrl);
    });
  });
}

function broadcastStealthState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cueglass:stealth-state-changed', {
      ...stealthState,
    });
  }
  updateTrayMenu();
}

function applyContentProtection(win, enabled) {
  if (!win || win.isDestroyed()) return;
  try {
    // On Windows 10 2004+ / Windows 11 this applies WDA_EXCLUDEFROMCAPTURE,
    // hiding the window from Zoom/Teams/Meet screen-share and screenshots.
    win.setContentProtection(Boolean(enabled));
  } catch {
    // Ignore on unsupported platforms
  }
}

function getWebcamAnchorBounds(preset) {
  const display = screen.getPrimaryDisplay();
  const area = display.workArea;
  const width = Math.min(720, Math.max(540, Math.round(area.width * 0.44)));
  const height = 264;
  const margin = 14;

  let x = area.x + Math.round((area.width - width) / 2);
  if (preset === 'top-left') {
    x = area.x + margin;
  } else if (preset === 'top-right') {
    x = area.x + area.width - width - margin;
  }

  return {
    x,
    y: area.y + 8,
    width,
    height,
  };
}

function applyWindowMode(mode, preset) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const targetMode = mode === 'interview-overlay' ? 'interview-overlay' : 'studio';

  if (stealthState.windowMode === 'studio' && targetMode === 'interview-overlay') {
    if (!mainWindow.isMaximized() && !mainWindow.isMinimized()) {
      lastStudioBounds = mainWindow.getBounds();
    }
  }

  stealthState.windowMode = targetMode;

  if (targetMode === 'interview-overlay') {
    const targetPreset = preset || stealthState.webcamPreset || 'top-center';
    stealthState.webcamPreset = targetPreset;
    const bounds = getWebcamAnchorBounds(targetPreset);

    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setMinimumSize(460, 180);
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    mainWindow.setSkipTaskbar(Boolean(stealthState.hideFromTaskbar));
    mainWindow.setOpacity(Math.min(1, Math.max(0.35, stealthState.overlayOpacity / 100)));
    mainWindow.setBounds(bounds, true);
    applyContentProtection(mainWindow, stealthState.captureProtection);
  } else {
    stealthState.clickThroughGhost = false;
    stealthState.isHidden = false;
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setSkipTaskbar(false);
    mainWindow.setOpacity(1);
    mainWindow.setMinimumSize(960, 620);
    mainWindow.setBounds(
      {
        width: Math.max(1080, lastStudioBounds.width || 1280),
        height: Math.max(700, lastStudioBounds.height || 820),
        x: lastStudioBounds.x,
        y: lastStudioBounds.y,
      },
      true
    );
    applyContentProtection(mainWindow, stealthState.captureProtection);
  }

  broadcastStealthState();
}

function togglePanicHide() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
    stealthState.isHidden = true;
  } else {
    // Focus-safe show so Zoom / IDE never loses foreground focus
    if (typeof mainWindow.showInactive === 'function') {
      mainWindow.showInactive();
    } else {
      mainWindow.show();
    }
    if (stealthState.windowMode === 'interview-overlay') {
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    stealthState.isHidden = false;
  }
  broadcastStealthState();
}

function createMainWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: true,
    show: false,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  applyContentProtection(mainWindow, stealthState.captureProtection);

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.searchParams.get('stage') === 'monitor') {
        openOrFocusMonitorWindow(`${parsed.search}${parsed.hash}`);
      }
    } catch {
      // Ignore invalid external URLs
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && stealthState.windowMode === 'interview-overlay') {
      event.preventDefault();
      mainWindow.hide();
      stealthState.isHidden = true;
      broadcastStealthState();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(localBaseUrl);
}

function openOrFocusMonitorWindow(queryAndHash) {
  const suffix =
    typeof queryAndHash === 'string' && queryAndHash.startsWith('?')
      ? queryAndHash
      : '?stage=monitor';
  const targetUrl = `${localBaseUrl}/${suffix}`.replace(/\/\?/, '/?');

  if (monitorWindow && !monitorWindow.isDestroyed()) {
    applyContentProtection(monitorWindow, stealthState.captureProtection);
    void monitorWindow.loadURL(targetUrl);
    monitorWindow.show();
    monitorWindow.focus();
    return true;
  }

  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const secondary = displays.find((d) => d.id !== primary.id) || primary;
  const area = secondary.workArea;

  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  monitorWindow = new BrowserWindow({
    title: 'CueGlass Stage Monitor',
    x: area.x + Math.round(area.width * 0.08),
    y: area.y + Math.round(area.height * 0.08),
    width: Math.min(1280, Math.round(area.width * 0.84)),
    height: Math.min(800, Math.round(area.height * 0.84)),
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  applyContentProtection(monitorWindow, stealthState.captureProtection);

  monitorWindow.on('closed', () => {
    monitorWindow = null;
  });

  void monitorWindow.loadURL(targetUrl);
  return true;
}

function registerGlobalShortcuts() {
  globalShortcut.unregisterAll();
  const bindings = [
    ['CommandOrControl+Shift+H', 'panicHide'],
    ['CommandOrControl+Shift+Space', 'togglePlay'],
    ['CommandOrControl+Shift+G', 'toggleGhost'],
    ['CommandOrControl+Shift+Up', 'speedUp'],
    ['CommandOrControl+Shift+Down', 'speedDown'],
    ['CommandOrControl+Shift+Left', 'prevCard'],
    ['CommandOrControl+Shift+Right', 'nextCard'],
    ['CommandOrControl+Shift+K', 'openQuickJump'],
  ];

  let registeredCount = 0;
  for (const [accelerator, action] of bindings) {
    try {
      const ok = globalShortcut.register(accelerator, () => {
        if (action === 'panicHide') {
          togglePanicHide();
          return;
        }
        if (action === 'toggleGhost') {
          stealthState.clickThroughGhost = !stealthState.clickThroughGhost;
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setIgnoreMouseEvents(stealthState.clickThroughGhost, {
              forward: true,
            });
          }
          broadcastStealthState();
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (action === 'openQuickJump') {
            if (!mainWindow.isVisible()) {
              mainWindow.show();
              stealthState.isHidden = false;
              broadcastStealthState();
            }
            mainWindow.focus();
          }
          mainWindow.webContents.send('cueglass:global-shortcut', action);
        }
      });
      if (ok) registeredCount += 1;
    } catch {
      // Ignore shortcut collision on OS
    }
  }

  stealthState.globalShortcutsRegistered = registeredCount > 0;
  broadcastStealthState();
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: stealthState.isHidden
        ? 'Show CueGlass (Ctrl+Shift+H)'
        : 'Panic-Hide CueGlass (Ctrl+Shift+H)',
      click: () => togglePanicHide(),
    },
    { type: 'separator' },
    {
      label:
        stealthState.windowMode === 'interview-overlay'
          ? 'Return to Full Studio'
          : 'Switch to Interview Overlay',
      click: () =>
        applyWindowMode(
          stealthState.windowMode === 'interview-overlay'
            ? 'studio'
            : 'interview-overlay'
        ),
    },
    {
      label: stealthState.clickThroughGhost
        ? 'Disable Click-Through Ghost Mode'
        : 'Enable Click-Through Ghost Mode',
      click: () => {
        stealthState.clickThroughGhost = !stealthState.clickThroughGhost;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setIgnoreMouseEvents(stealthState.clickThroughGhost, {
            forward: true,
          });
        }
        broadcastStealthState();
      },
    },
    {
      label: stealthState.captureProtection
        ? 'Screen-Share Stealth: ON'
        : 'Screen-Share Stealth: OFF',
      click: () => {
        stealthState.captureProtection = !stealthState.captureProtection;
        applyContentProtection(mainWindow, stealthState.captureProtection);
        applyContentProtection(monitorWindow, stealthState.captureProtection);
        broadcastStealthState();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit CueGlass',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const iconCandidates = [
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'public', 'pwa-192x192.png'),
  ];
  let icon = nativeImage.createEmpty();
  for (const candidate of iconCandidates) {
    if (fs.existsSync(candidate)) {
      icon = nativeImage.createFromPath(candidate);
      break;
    }
  }
  tray = new Tray(icon);
  tray.setToolTip('CueGlass Studio — Live Interview Teleprompter');
  tray.on('click', () => togglePanicHide());
  updateTrayMenu();
}

function startMeetingAppWatcher() {
  if (process.platform !== 'win32') return;
  const WATCHED_PROCESSES = [
    { match: 'zoom.exe', label: 'Zoom' },
    { match: 'ms-teams.exe', label: 'Microsoft Teams' },
    { match: 'teams.exe', label: 'Microsoft Teams' },
    { match: 'ciscocollabhost.exe', label: 'Webex' },
    { match: 'obs64.exe', label: 'OBS Studio' },
  ];

  const poll = () => {
    exec('tasklist /FO CSV /NH', { timeout: 2500 }, (err, stdout) => {
      if (err || !stdout) return;
      const lower = stdout.toLowerCase();
      let found = null;
      for (const proc of WATCHED_PROCESSES) {
        if (lower.includes(proc.match)) {
          found = proc.label;
          break;
        }
      }
      if (found !== stealthState.detectedMeetingApp) {
        stealthState.detectedMeetingApp = found;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('cueglass:meeting-app-detected', found);
        }
        broadcastStealthState();
      }
    });
  };

  poll();
  meetingPollTimer = setInterval(poll, 4500);
}

function registerIpcHandlers() {
  ipcMain.handle('cueglass:get-stealth-state', () => ({ ...stealthState }));

  ipcMain.handle('cueglass:set-window-mode', (_event, mode, preset) => {
    applyWindowMode(mode, preset);
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:set-capture-protection', (_event, enabled) => {
    stealthState.captureProtection = Boolean(enabled);
    applyContentProtection(mainWindow, stealthState.captureProtection);
    applyContentProtection(monitorWindow, stealthState.captureProtection);
    broadcastStealthState();
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:set-hide-taskbar', (_event, hidden) => {
    stealthState.hideFromTaskbar = Boolean(hidden);
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      stealthState.windowMode === 'interview-overlay'
    ) {
      mainWindow.setSkipTaskbar(stealthState.hideFromTaskbar);
    }
    broadcastStealthState();
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:set-click-through', (_event, enabled) => {
    stealthState.clickThroughGhost = Boolean(enabled);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setIgnoreMouseEvents(stealthState.clickThroughGhost, {
        forward: true,
      });
    }
    broadcastStealthState();
    return { ...stealthState };
  });

  ipcMain.on('cueglass:temp-mouse-capture', (_event, capture) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!stealthState.clickThroughGhost) return;
    mainWindow.setIgnoreMouseEvents(!capture, { forward: true });
  });

  ipcMain.handle('cueglass:set-overlay-opacity', (_event, opacityPercent) => {
    const clamped = Math.min(100, Math.max(35, Number(opacityPercent) || 88));
    stealthState.overlayOpacity = clamped;
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      stealthState.windowMode === 'interview-overlay'
    ) {
      mainWindow.setOpacity(clamped / 100);
    }
    broadcastStealthState();
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:snap-overlay', (_event, preset) => {
    const targetPreset = preset || 'top-center';
    stealthState.webcamPreset = targetPreset;
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      stealthState.windowMode === 'interview-overlay'
    ) {
      mainWindow.setBounds(getWebcamAnchorBounds(targetPreset), true);
    }
    broadcastStealthState();
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:toggle-panic-hide', () => {
    togglePanicHide();
    return { ...stealthState };
  });

  ipcMain.handle('cueglass:window-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('cueglass:window-toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.handle('cueglass:window-close', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('cueglass:open-monitor-window', (_event, queryAndHash) => {
    return openOrFocusMonitorWindow(queryAndHash);
  });

  ipcMain.handle('cueglass:load-disk-backup', () => {
    try {
      const target = getStudioDataPath();
      if (!fs.existsSync(target)) return null;
      return fs.readFileSync(target, 'utf8');
    } catch {
      return null;
    }
  });

  ipcMain.handle('cueglass:save-disk-backup', (_event, json) => {
    try {
      if (typeof json !== 'string') return false;
      const target = getStudioDataPath();
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, json, 'utf8');
      fs.renameSync(tmp, target);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('cueglass:get-bundled-vosk-url', () => {
    try {
      const modelsDir = getModelsDirectory();
      if (!fs.existsSync(modelsDir)) return null;
      const entries = fs.readdirSync(modelsDir);
      const archive = entries.find(
        (name) => name.endsWith('.tar.gz') || name.endsWith('.tgz')
      );
      if (!archive) return null;
      return `${localBaseUrl}/local-models/${encodeURIComponent(archive)}`;
    } catch {
      return null;
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await startLocalStaticServer();
    registerIpcHandlers();
    createMainWindow();
    createTray();
    registerGlobalShortcuts();
    startMeetingAppWatcher();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (meetingPollTimer) clearInterval(meetingPollTimer);
    if (localServer) {
      try {
        localServer.close();
      } catch {
        // Ignore close errors
      }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

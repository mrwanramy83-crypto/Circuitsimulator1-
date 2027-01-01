const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

const PREFERRED_PORT = 45719;
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ICON_PATH = path.resolve(__dirname, '..', 'public', 'pwa-512x512.png');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

let mainWindow = null;
let staticServer = null;
let serverUrl = null;

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
        let target = path.resolve(DIST_DIR, safeRel);

        // Prevent path traversal outside dist/
        if (!target.startsWith(DIST_DIR)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          // SPA fallback for client routes
          target = path.join(DIST_DIR, 'index.html');
        }

        const ext = path.extname(target).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        fs.createReadStream(target).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Server Error');
      }
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1');
        return;
      }
      reject(err);
    });

    server.on('listening', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Could not determine server address'));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });

    server.listen(PREFERRED_PORT, '127.0.0.1');
  });
}

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'مارو لاب — Maro Lab',
    backgroundColor: '#0C0D11',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        // Keep Firebase OAuth popups inside Electron
        if (
          parsed.hostname.endsWith('.firebaseapp.com') ||
          parsed.hostname === 'accounts.google.com'
        ) {
          return { action: 'allow' };
        }
        if (parsed.origin !== new URL(url).origin) {
          void shell.openExternal(targetUrl);
          return { action: 'deny' };
        }
      }
    } catch {
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  void win.loadURL(url);
  return win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const started = await startStaticServer();
      staticServer = started.server;
      serverUrl = started.url;
      mainWindow = createWindow(serverUrl);
    } catch (err) {
      console.error('Failed to start Maro Lab desktop server:', err);
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
        mainWindow = createWindow(serverUrl);
      }
    });
  });

  app.on('window-all-closed', () => {
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

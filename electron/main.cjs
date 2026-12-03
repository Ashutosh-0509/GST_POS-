// Electron Main Process (Spec Section 3 & 4)
// Starts the local Express + encrypted SQLite backend and opens the React UI in a native desktop window.

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');

let mainWindow = null;
let serverProc = null;
const APP_PORT = process.env.PORT || 47371;

function waitForServer(url, retries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      http.get(url, (res) => {
        res.resume();
        resolve();
      }).on('error', () => {
        if (n <= 0) reject(new Error('Backend server did not start in time'));
        else setTimeout(() => attempt(n - 1), 250);
      });
    };
    attempt(retries);
  });
}

function startBackend() {
  const rootDir = path.resolve(__dirname, '..');
  const serverEntry = path.join(rootDir, 'server.js');
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });

  serverProc = spawn(process.execPath, [serverEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      FGSB_HOME: process.env.FGSB_HOME || rootDir,
      PORT: String(APP_PORT),
    },
    stdio: 'pipe',
  });
  serverProc.stderr?.on('data', (d) => console.error('[server]', d.toString()));
}

async function createWindow() {
  startBackend();
  await waitForServer(`http://127.0.0.1:${APP_PORT}/api/version`).catch(() => {});

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'Billbook Pro — GST Billing & POS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL(`http://127.0.0.1:${APP_PORT}`);
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('print-silent', async () => {
  if (!mainWindow) return false;
  return new Promise((resolve) => {
    mainWindow.webContents.print({ silent: false, printBackground: true }, (ok) => resolve(ok));
  });
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) serverProc.kill();
  if (process.platform !== 'darwin') app.quit();
});

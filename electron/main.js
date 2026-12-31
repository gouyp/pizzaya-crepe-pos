const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'بيتزايا وكريب — نظام إدارة المطعم',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  Menu.setApplicationMenu(null);
  win.maximize();

  // Works both inside packaged electron-builder EXE (web/index.html) and locally (../index.html)
  const bundledIndex = path.join(__dirname, 'web', 'index.html');
  const localIndex = path.join(__dirname, '..', 'index.html');
  win.loadFile(fs.existsSync(bundledIndex) ? bundledIndex : localIndex);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const emptyData = {
  meals: [],
  templates: [],
  weights: {},
};

function getDataPath() {
  return path.join(app.getPath('userData'), 'intake-data.json');
}

function normalizeData(data) {
  if (!data || typeof data !== 'object') {
    return emptyData;
  }

  return {
    meals: Array.isArray(data.meals) ? data.meals : [],
    templates: Array.isArray(data.templates) ? data.templates : [],
    weights: data.weights && typeof data.weights === 'object' ? data.weights : {},
  };
}

function readData() {
  try {
    return normalizeData(JSON.parse(fs.readFileSync(getDataPath(), 'utf8')));
  } catch {
    return emptyData;
  }
}

function writeData(data) {
  const dataPath = getDataPath();
  fs.mkdirSync(path.dirname(dataPath), { recursive: true });
  fs.writeFileSync(dataPath, JSON.stringify(normalizeData(data), null, 2));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    title: 'Intake Tracker',
    autoHideMenuBar: true,
    backgroundColor: '#111511',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

ipcMain.handle('intake-store:load', () => readData());
ipcMain.handle('intake-store:save', (_event, data) => {
  writeData(data);
  return true;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

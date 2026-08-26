const { app, BrowserWindow } = require('electron');
const path = require('path');
const isDev = process.env.NODE_ENV === 'development';

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    icon: path.join(__dirname, 'public/branding/logo-icon.png'),
    title: "مؤسسة جمال الخير"
  });

  // في حالة الإنتاج، قم بتحميل ملف index.html من مجلد dist
  if (!isDev) {
    win.loadFile(path.join(__dirname, 'dist/index.html'));
  } else {
    // في حالة التطوير، قم بالتحميل من السيرفر المحلي
    win.loadURL('http://localhost:3000');
  }

  // إخفاء القائمة الافتراضية
  win.setMenuBarVisibility(false);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

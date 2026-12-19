const { app, BrowserWindow, Menu, Notification, Tray, nativeImage, session, shell } = require('electron')
const path = require('path')

const ZITE_URL = 'https://zite-music.vercel.app'
const ICON_PATH = path.join(__dirname, '..', 'public', 'zite-icon-512.png')

let mainWindow = null
let tray = null
let isQuitting = false

// Enforce single instance (like Spotify Desktop)
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

function isAllowedInApp(url) {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    return (
      host === 'zite-music.vercel.app' ||
      host.endsWith('.supabase.co') ||
      host === 'accounts.google.com' ||
      host.endsWith('.google.com') ||
      host.endsWith('.googleusercontent.com')
    )
  } catch {
    return false
  }
}

function createWindow() {
  const icon = nativeImage.createFromPath(ICON_PATH)

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 540,
    title: 'Zite',
    icon,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  })

  // Remove default legacy menu bar for a clean streaming-app look
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInApp(url)) {
      mainWindow?.loadURL(url)
      return { action: 'deny' }
    }
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('did-fail-load', () => {
    const offlineHtml = `
      <!doctype html>
      <html>
        <head><meta charset="utf-8"><title>Zite — Offline</title></head>
        <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#050705;color:#f4f7f4;font-family:Segoe UI,system-ui,sans-serif;text-align:center;">
          <div style="padding:28px;max-width:360px;">
            <h2 style="margin:0 0 8px;color:#00e65a;">Zite</h2>
            <p style="margin:0 0 18px;color:#9aa79d;font-size:14px;">Unable to connect right now. Check your internet connection and try again.</p>
            <button onclick="location.href='${ZITE_URL}'" style="height:40px;padding:0 22px;border:0;border-radius:999px;background:#00e65a;color:#03150a;font-weight:700;cursor:pointer;">Retry</button>
          </div>
        </body>
      </html>
    `
    void mainWindow?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(offlineHtml)}`)
  })

  mainWindow.on('close', (event) => {
    if (!isQuitting && process.platform === 'darwin') {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  void mainWindow.loadURL(ZITE_URL)
}

function createTray() {
  try {
    const trayIcon = nativeImage.createFromPath(ICON_PATH).resize({ width: 16, height: 16 })
    tray = new Tray(trayIcon)
    tray.setToolTip('Zite Music')
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Open Zite',
          click: () => {
            if (!mainWindow) createWindow()
            mainWindow?.show()
            mainWindow?.focus()
          },
        },
        { type: 'separator' },
        {
          label: 'Quit Zite',
          click: () => {
            isQuitting = true
            app.quit()
          },
        },
      ]),
    )
    tray.on('double-click', () => {
      mainWindow?.show()
      mainWindow?.focus()
    })
  } catch {
    // ignore tray errors on unsupported environments
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.zitemusic.desktop')

  // Guarantee Zite never auto-starts when the user turns on Windows or macOS
  if (app.isPackaged) {
    try {
      app.setLoginItemSettings({ openAtLogin: false })
    } catch {
      // ignore on unsupported platforms
    }
  }

  // Allow only essential streaming permissions (notifications & media playback)
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = ['notifications', 'media']
    callback(allowed.includes(permission))
  })

  createWindow()
  createTray()

  // Gentle once-a-day desktop reminder (never hourly)
  const ONE_DAY_MS = 24 * 60 * 60 * 1000
  setInterval(() => {
    if (Notification.isSupported()) {
      const icon = nativeImage.createFromPath(ICON_PATH)
      const note = new Notification({
        title: 'Zite · Stream. Discover. Enjoy.',
        body: 'Fresh Nigerian hits, Gospel praise & your Vibe mix are waiting.',
        icon,
      })
      note.on('click', () => {
        if (!mainWindow) createWindow()
        mainWindow?.show()
        mainWindow?.focus()
      })
      note.show()
    }
  }, ONE_DAY_MS)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    } else {
      mainWindow?.show()
    }
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

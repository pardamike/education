import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, ipcMain, session } from 'electron'

// The players and their stars are kept in one small file in the app's own data folder:
//   macOS    ~/Library/Application Support/dinogarten/players.json
//   Windows  %APPDATA%\dinogarten\players.json
// Deleting that file starts everyone afresh; copying it is a backup.
const savesFile = (): string => join(app.getPath('userData'), 'players.json')

ipcMain.handle('saves:read', async (): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(savesFile(), 'utf8'))
  } catch {
    // No file yet: nobody has played.
    return null
  }
})

ipcMain.handle('saves:write', async (_event, saves: unknown): Promise<void> => {
  // Written beside the real file and then swapped in, so a crash mid-write cannot leave half a file.
  const draft = `${savesFile()}.new`
  await mkdir(dirname(draft), { recursive: true })
  await writeFile(draft, JSON.stringify(saves, null, 2))
  await rename(draft, savesFile())
})

// Automated test runs set this: no window is ever shown and the app never takes focus or appears in the Dock,
// yet the page keeps running, so its animation loop, sounds and screenshots all work.
const hidden = Boolean(process.env['DINOGARTEN_HIDDEN'])

// The game never uses the internet. The dev server's address is the only outside address allowed, and only under `pnpm dev`.
const devServerUrl = process.env['ELECTRON_RENDERER_URL']
const devServerOrigin = devServerUrl ? new URL(devServerUrl).origin : null

function isOwnAddress(address: string): boolean {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return false
  }
  if (['file:', 'blob:', 'data:', 'devtools:'].includes(url.protocol)) return true
  // The dev server also talks over a websocket for hot reloading.
  if (devServerOrigin && url.origin === devServerOrigin) return true
  if (devServerOrigin && url.host === new URL(devServerOrigin).host && ['ws:', 'wss:'].includes(url.protocol)) return true
  return false
}

// Cancels every request that leaves the app's own files, and refuses everything else a page could ask for.
function lockDown(): void {
  const { defaultSession } = session
  defaultSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !isOwnAddress(details.url) }))
  defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  defaultSession.setPermissionCheckHandler(() => false)
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'Dinogarten',
    backgroundColor: '#a9defa',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Otherwise the spellchecker may download dictionaries (it does on Windows).
      spellcheck: false,
      // A window nobody can see would otherwise be slowed to a crawl, and the game's loop with it.
      backgroundThrottling: !hidden
    }
  })
  // Automated previews set this so the window appears without taking the keyboard from whoever is typing.
  const quiet = Boolean(process.env['DINOGARTEN_PREVIEW'])
  if (!hidden) win.once('ready-to-show', () => (quiet ? win.showInactive() : win.show()))

  // No pop-up windows, and the page never leaves the game's own page.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, address) => {
    if (address !== win.webContents.getURL()) event.preventDefault()
  })

  // electron-vite sets the dev server address while `pnpm dev` is running; a built app loads its own files.
  if (devServerUrl) {
    void win.loadURL(devServerUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// A preview or hidden run must not become the active app either, or it would swallow keystrokes meant for another window.
if ((process.env['DINOGARTEN_PREVIEW'] || hidden) && process.platform === 'darwin') app.setActivationPolicy('accessory')

void app.whenReady().then(() => {
  lockDown()
  createWindow()
})

// A game, not a document app: closing the window quits, on macOS too.
app.on('window-all-closed', () => app.quit())

import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import os from 'node:os'
import {
  registerQuasarRuntime,
  resolveElectronAssetsPath
} from '#q-app/electron/main'
import { createGameServer, localAddresses, DEFAULT_PORT } from '../server/gameServer.js'
import { ensureCloudflared, startTunnel } from '../server/tunnel.js'
import { saveSummary, listSlots, writeSlot, readSlot, deleteSlot } from '../server/persistence.js'

// needed in case process is undefined under Linux
const platform = process.platform || os.platform()

/** @type {ReturnType<typeof createGameServer> | null} */
let gameServer = null
let hostInfo = null
/** @type {{url:string, code:string, stop:()=>void, child:any} | null} */
let tunnel = null
let tunnelStarting = null

async function createWindow (options = {}) {
  const testingPlayer = options.playerPort !== undefined
  const mainWindow = new BrowserWindow({
    icon: resolveElectronAssetsPath('icons/icon.png'), // Windows and Linux
    width: 1400,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0e0c0a',
    useContentSize: true,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      preload: testingPlayer ? undefined : path.join(import.meta.dirname, 'electron-preload.cjs')
    }
  })

  // open external links (e.g. Google Sheet) in the system browser, never inside the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  const query = testingPlayer ? { playtest: 'player', room: `http://localhost:${options.playerPort}` } : {}
  if (import.meta.env.QUASAR_DEV) {
    const url = new URL(import.meta.env.QUASAR_APP_URL)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    await mainWindow.loadURL(url.href)
  } else {
    await mainWindow.loadFile('index.html', { query })
  }

  if (import.meta.env.QUASAR_DEBUG) {
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools()
    })
  }
}

ipcMain.handle('host:openPlayerTest', async () => {
  if (!gameServer?.room.gmConnected()) return { ok: false, error: 'ให้ GM เข้าห้องก่อนเปิดหน้าต่างทดสอบ' }
  await createWindow({ playerPort: hostInfo.port })
  return { ok: true }
})

// ---- Host a multiplayer room from inside the app ----
// the room is autosaved here after every action
const autosavePath = () => path.join(app.getPath('userData'), 'saves', 'autosave.json')

ipcMain.handle('host:saveInfo', () => saveSummary(autosavePath()))

// ---- Named save slots (campaign files kept on the host) ----
const slotsDir = () => path.join(app.getPath('userData'), 'saves', 'slots')

async function slotCall (fn) {
  try {
    return { ok: true, ...(await fn()) }
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) }
  }
}

ipcMain.handle('slots:list', () => slotCall(async () => ({ slots: await listSlots(slotsDir()) })))

ipcMain.handle('slots:save', (_e, { name } = {}) => slotCall(async () => {
  if (!gameServer) throw new Error('ต้องเปิดห้องก่อน')
  return writeSlot(slotsDir(), name, gameServer.exportCampaign())
}))

ipcMain.handle('slots:load', (_e, { file } = {}) => slotCall(async () => {
  if (!gameServer) throw new Error('ต้องเปิดห้องก่อน')
  gameServer.importCampaign(await readSlot(slotsDir(), file))
  return {}
}))

ipcMain.handle('slots:delete', (_e, { file } = {}) => slotCall(async () => {
  await deleteSlot(slotsDir(), file)
  return {}
}))

ipcMain.handle('host:start', async (_e, opts = {}) => {
  if (gameServer) return { ok: true, ...hostInfo }
  const port = Number(opts.port) || DEFAULT_PORT
  if (port < 1024 || port > 65535) return { ok: false, error: 'พอร์ตต้องอยู่ระหว่าง 1024–65535' }
  const password = String(opts.password ?? '').slice(0, 64)
  const server = createGameServer({
    port,
    roomName: String(opts.roomName ?? '').slice(0, 60) || undefined,
    password,
    savePath: autosavePath(),
    resume: opts.resume !== false
  })
  try {
    const info = await server.start()
    gameServer = server
    hostInfo = { ...info, locked: Boolean(password) }
    return { ok: true, ...hostInfo }
  } catch (err) {
    const msg = err?.code === 'EADDRINUSE' ? `พอร์ต ${port} ถูกใช้งานอยู่ ลองพอร์ตอื่น` : String(err?.message ?? err)
    return { ok: false, error: msg }
  }
})

ipcMain.handle('host:stop', async () => {
  stopTunnel()
  if (gameServer) await gameServer.stop()
  gameServer = null
  hostInfo = null
  return { ok: true }
})

ipcMain.handle('host:status', () => ({
  hosting: Boolean(gameServer),
  port: hostInfo?.port ?? null,
  locked: Boolean(hostInfo?.locked),
  lastSavedAt: gameServer?.lastSavedAt ?? null,
  addresses: localAddresses(),
  tunnelUrl: tunnel?.url ?? null,
  tunnelCode: tunnel?.code ?? null
}))

// ---- Online link (Cloudflare Quick Tunnel): friends join over the internet, no VPN needed ----
function stopTunnel () {
  if (tunnel) tunnel.stop()
  tunnel = null
}

ipcMain.handle('tunnel:start', async e => {
  if (!gameServer) return { ok: false, error: 'ต้องเปิดห้องก่อน' }
  if (tunnel) return { ok: true, url: tunnel.url, code: tunnel.code }
  if (tunnelStarting) return tunnelStarting
  const sender = e.sender
  const progress = p => { if (!sender.isDestroyed()) sender.send('tunnel:progress', p) }
  tunnelStarting = (async () => {
    try {
      const bin = await ensureCloudflared(path.join(app.getPath('userData'), 'bin'), progress)
      progress({ stage: 'connect' })
      const t = await startTunnel(bin, hostInfo.port)
      tunnel = t
      t.child.on('exit', () => {
        if (tunnel === t) {
          tunnel = null
          progress({ stage: 'closed' })
        }
      })
      return { ok: true, url: t.url, code: t.code }
    } catch (err) {
      return { ok: false, error: String(err?.message ?? err) }
    } finally {
      tunnelStarting = null
    }
  })()
  return tunnelStarting
})

ipcMain.handle('tunnel:stop', () => {
  stopTunnel()
  return { ok: true }
})

void app.whenReady().then(() => {
  registerQuasarRuntime()
  void createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopTunnel()
  try {
    gameServer?.flushSync()
  } catch (err) {
    console.error('[autosave] final save failed', err)
  }
  if (gameServer) void gameServer.stop()
})

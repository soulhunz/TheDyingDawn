// Socket.IO transport for a single game Room.
// Used inside Electron (host mode) and by server/standalone.js.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { Server } from 'socket.io'
import { Room, GameError } from './room.js'
import { createAutosaver, readSave, archiveSave } from './persistence.js'
import { DEFAULT_PORT } from '../src/game/net.js'

export { DEFAULT_PORT }
const PROTOCOL = 'dying-dawn/1'

export function localAddresses () {
  const out = []
  for (const [ifname, list] of Object.entries(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) out.push({ name: ifname, address: a.address })
    }
  }
  return out
}

/**
 * @param {{port?:number, roomName?:string, password?:string, savePath?:string, resume?:boolean, log?:(msg:string)=>void}} opts
 *   password: optional room password (recommended when the room is exposed to the internet)
 *   savePath: autosave file; the room is saved after every action
 *   resume:   continue from savePath if it exists (otherwise the old save is kept as a backup and a new game starts)
 */
export function createGameServer ({ port = DEFAULT_PORT, roomName, password = '', savePath = null, resume = true, log = console.log } = {}) {
  const httpServer = createServer((req, res) => {
    // simple health check so players can test the address in a browser
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' })
    res.end(JSON.stringify({ protocol: PROTOCOL, room: room.state.name, locked: Boolean(password), players: Object.values(room.state.players).filter(p => p.connected).length }))
  })
  const io = new Server(httpServer, {
    cors: { origin: '*' },
    maxHttpBufferSize: 2e6 // campaign imports
  })
  const room = new Room({ name: roomName })
  const autosaver = savePath ? createAutosaver(savePath, () => room.snapshot(), { log }) : null

  let pending = false
  function broadcast () {
    // every state change is persisted (coalesced) on the host
    autosaver?.schedule()
    // coalesce bursts of actions into one update per tick
    if (pending) return
    pending = true
    setImmediate(() => {
      pending = false
      for (const socket of io.sockets.sockets.values()) {
        if (socket.data.playerId) socket.emit('state', room.viewFor(socket.data.playerId))
      }
    })
  }

  io.on('connection', socket => {
    socket.on('join', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      try {
        const { playerId, name, wantGm } = payload ?? {}
        if (password && String(payload?.password ?? '') !== password) throw new GameError('รหัสผ่านห้องไม่ถูกต้อง')
        if (typeof playerId !== 'string' || playerId.length < 8 || playerId.length > 64) throw new GameError('รหัสผู้เล่นไม่ถูกต้อง')
        // one live socket per player: drop the older connection
        for (const other of io.sockets.sockets.values()) {
          if (other.id !== socket.id && other.data.playerId === playerId) other.disconnect(true)
        }
        socket.data.playerId = playerId
        room.join(playerId, name, { wantGm: Boolean(wantGm) })
        reply({ ok: true, protocol: PROTOCOL, state: room.viewFor(playerId) })
        broadcast()
      } catch (err) {
        reply({ ok: false, error: err instanceof GameError ? err.message : 'เข้าห้องไม่สำเร็จ' })
        if (!(err instanceof GameError)) log(`[join] ${err.stack}`)
      }
    })

    socket.on('action', (msg, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const pid = socket.data.playerId
      if (!pid) return reply({ ok: false, error: 'ยังไม่ได้เข้าร่วมห้อง' })
      try {
        const result = room.handle(pid, String(msg?.type ?? ''), msg?.payload)
        reply({ ok: true, result })
        broadcast()
      } catch (err) {
        reply({ ok: false, error: err instanceof GameError ? err.message : 'เกิดข้อผิดพลาดในเซิร์ฟเวอร์' })
        if (!(err instanceof GameError)) log(`[action ${msg?.type}] ${err.stack}`)
      }
    })

    socket.on('disconnect', () => {
      const pid = socket.data.playerId
      if (!pid) return
      const stillHere = [...io.sockets.sockets.values()].some(s => s.data.playerId === pid)
      if (!stillHere) {
        room.disconnect(pid)
        broadcast()
      }
    })
  })

  return {
    room,
    async start () {
      await new Promise((resolve, reject) => {
        httpServer.once('error', reject)
        httpServer.listen(port, '0.0.0.0', () => {
          httpServer.off('error', reject)
          resolve()
        })
      })
      let resumed = false
      let warning = null
      if (savePath) {
        if (resume) {
          try {
            const data = await readSave(savePath)
            if (data) {
              room.loadSnapshot(data.state, { full: true })
              resumed = true
              room.system(`💾 เล่นต่อจากเซฟอัตโนมัติ (${new Date(data.savedAt).toLocaleString('th-TH')})`)
            }
          } catch (err) {
            await archiveSave(savePath)
            warning = `เซฟเดิมเปิดไม่ได้ (${err.message}) — เก็บไว้เป็นไฟล์สำรองแล้วเริ่มเกมใหม่`
            log(`[autosave] ${warning}`)
          }
        } else {
          await archiveSave(savePath)
        }
        autosaver.schedule()
      }
      log(`[dying-dawn] room "${room.state.name}" listening on port ${port}${resumed ? ' (resumed)' : ''}`)
      return { port, addresses: localAddresses(), resumed, warning }
    },
    async stop () {
      await autosaver?.flush()
      await new Promise(resolve => {
        io.close(() => resolve())
      })
    },
    /** synchronous last-chance save (app quitting) */
    flushSync () {
      autosaver?.flushSync()
    },
    get lastSavedAt () {
      return autosaver?.lastSavedAt ?? null
    }
  }
}

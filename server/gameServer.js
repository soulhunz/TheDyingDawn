// Socket.IO transport for a single game Room.
// Used inside Electron (host mode) and by server/standalone.js.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { timingSafeEqual } from 'node:crypto'
import { Server } from 'socket.io'
import { Room, GameError } from './room.js'
import { createAutosaver, readSave, archiveSave } from './persistence.js'
import { DEFAULT_PORT } from '../src/game/net.js'

export { DEFAULT_PORT }
const PROTOCOL = 'dying-dawn/1'
const MAX_PASSWORD_FAILS = 8
const PASSWORD_LOCK_MS = 60_000

/**
 * A socket from the host machine itself: loopback and not relayed by the Cloudflare tunnel
 * (cloudflared also connects from loopback, but Cloudflare always adds these headers).
 */
function isHostConnection (socket) {
  const h = socket.handshake.headers ?? {}
  if (h['cf-connecting-ip'] || h['x-forwarded-for'] || h['cf-ray']) return false
  return /^(127\.|::1$|::ffff:127\.)/.test(String(socket.handshake.address ?? ''))
}

function clientAddress (socket) {
  const h = socket.handshake.headers ?? {}
  return String(h['cf-connecting-ip'] ?? socket.handshake.address ?? '?')
}

function samePassword (given, expected) {
  const a = Buffer.from(String(given ?? ''))
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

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
    maxHttpBufferSize: 6e6 // campaign imports and uploaded map images (3 MB as base64)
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

  // wrong-password attempts per client address: { count, until }
  const passwordFails = new Map()

  function kickSockets (playerId) {
    for (const s of io.sockets.sockets.values()) {
      if (s.data.playerId === playerId) {
        s.emit('kicked', { message: 'คุณถูก GM เชิญออกจากห้อง' })
        s.data.playerId = null
        s.disconnect(true)
      }
    }
  }

  io.on('connection', socket => {
    socket.on('join', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      try {
        const { playerId, name, wantGm } = payload ?? {}
        if (password) {
          const addr = clientAddress(socket)
          const f = passwordFails.get(addr)
          if (f && f.count >= MAX_PASSWORD_FAILS && f.until > Date.now()) throw new GameError('ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่')
          if (!samePassword(payload?.password, password)) {
            const next = f && f.until > Date.now() ? f.count + 1 : 1
            passwordFails.set(addr, { count: next, until: Date.now() + PASSWORD_LOCK_MS })
            throw new GameError('รหัสผ่านห้องไม่ถูกต้อง')
          }
          passwordFails.delete(addr)
        }
        if (typeof playerId !== 'string' || playerId.length < 8 || playerId.length > 64) throw new GameError('รหัสผู้เล่นไม่ถูกต้อง')
        if (payload?.playerTest === true && (!room.state.gmId || room.isGm(playerId))) {
          throw new GameError('ให้ GM เปิดโต๊ะก่อน แล้วเข้าร่วมด้วยตัวตนผู้เล่น')
        }
        // validate before dropping the older connection (a kicked player must not knock anyone off)
        room.join(playerId, name, { wantGm: payload?.playerTest !== true && Boolean(wantGm), trusted: isHostConnection(socket) })
        // one live socket per player: drop the older connection
        for (const other of io.sockets.sockets.values()) {
          if (other.id !== socket.id && other.data.playerId === playerId) other.disconnect(true)
        }
        socket.data.playerId = playerId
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
        const result = room.handleLive(pid, String(msg?.type ?? ''), msg?.payload)
        reply({ ok: true, result })
        if (msg.type === 'player:kick' && result?.kickedId) kickSockets(result.kickedId)
        broadcast()
      } catch (err) {
        reply({ ok: false, error: err instanceof GameError ? err.message : 'เกิดข้อผิดพลาดในเซิร์ฟเวอร์' })
        if (!(err instanceof GameError)) log(`[action ${msg?.type}] ${err.stack}`)
      }
    })

    // uploaded map image, sent once per id (only to players who joined the room)
    socket.on('map-image', (id, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const img = room.state.mapImage
      if (!socket.data.playerId) return reply({ ok: false, error: 'ยังไม่ได้เข้าร่วมห้อง' })
      if (!img || img.id !== id) return reply({ ok: false, error: 'ไม่พบภาพแผนที่' })
      reply({ ok: true, id: img.id, mime: img.mime, data: img.data })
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
    /** campaign export for host-side save slots */
    exportCampaign () {
      return room.exportCampaign({ includePrivateLog: true })
    },
    /** load a campaign (save slot) into the running room and push it to everyone */
    importCampaign (data) {
      room.importCampaign(data)
      room.system('📂 โหลดแคมเปญจากช่องเซฟแล้ว')
      broadcast()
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

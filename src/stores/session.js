// Multiplayer session: connection to a room server (hosted in-app or elsewhere).
import { defineStore, acceptHMRUpdate } from 'pinia'
import { LocalStorage, SessionStorage } from 'quasar'
import { io } from 'socket.io-client'
import { normalizeRoomAddress } from '@/game/net.js'

export { normalizeRoomAddress }

const PROFILE_KEY = 'dawn.profile.v1'
const TEST_PROFILE_KEY = 'dawn.playtest.v1'
const launchParams = new URLSearchParams(window.location.search)
const playerTest = launchParams.get('playtest') === 'player'

function newPlayerId () {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return 'p' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

function loadProfile () {
  const p = playerTest ? SessionStorage.getItem(TEST_PROFILE_KEY) ?? {} : LocalStorage.getItem(PROFILE_KEY) ?? {}
  if (!p.playerId) p.playerId = newPlayerId()
  return {
    playerId: p.playerId,
    name: p.name ?? (playerTest ? 'ผู้เล่นทดสอบ' : ''),
    lastUrl: p.lastUrl ?? (playerTest ? launchParams.get('room') : null) ?? 'http://localhost:3999',
    port: p.port ?? 3999
  }
}

let socket = null
let tunnelUnsub = null
let mapImageLoading = null

function base64ToBlobUrl (mime, data) {
  const bin = atob(data)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: mime }))
}

export const useSessionStore = defineStore('session', {
  state: () => ({
    profile: loadProfile(),
    playerTest,
    status: 'idle', // idle | connecting | connected | reconnecting | error
    error: null,
    url: null,
    room: null, // state view from the server
    mapImage: { id: null, url: null }, // uploaded map image, fetched once per id
    hosting: false,
    hostLocked: false,
    hostAddresses: [],
    tunnel: { status: 'off', url: null, code: null, percent: 0, stage: null, error: null } // off | starting | on | error
  }),

  getters: {
    connected: s => s.status === 'connected' && Boolean(s.room),
    isGm: s => Boolean(s.room?.isGm),
    me: s => s.room?.players?.[s.profile.playerId] ?? null,
    myCharacters: s => Object.values(s.room?.characters ?? {}).filter(c => c.ownerId === s.profile.playerId),
    tokensList: s => Object.values(s.room?.tokens ?? {}),
    canHost: () => typeof window !== 'undefined' && Boolean(window.dawnHost?.isElectron)
  },

  actions: {
    saveProfile () {
      if (this.playerTest) SessionStorage.set(TEST_PROFILE_KEY, this.profile)
      else LocalStorage.set(PROFILE_KEY, this.profile)
    },

    /** Connect and join a room (IP:port, URL or online room code). Resolves once joined. */
    connect (rawUrl, { wantGm = false, password = '' } = {}) {
      const url = normalizeRoomAddress(rawUrl)
      this.disconnect()
      this.status = 'connecting'
      this.error = null
      this.url = url
      this.profile.lastUrl = url
      this.saveProfile()

      socket = io(url, { transports: ['websocket'], reconnectionDelayMax: 4000, timeout: 6000 })
      const join = () => socket.timeout(6000).emitWithAck('join', {
        playerId: this.profile.playerId,
        name: this.profile.name,
        wantGm: !this.playerTest && wantGm,
        playerTest: this.playerTest,
        password
      })

      socket.on('state', s => { this.room = s; this.syncMapImage() })
      socket.on('kicked', ({ message } = {}) => {
        this.error = message || 'คุณถูก GM เชิญออกจากห้อง'
        this.status = 'error'
      })
      socket.io.on('reconnect_attempt', () => { this.status = 'reconnecting' })
      socket.on('disconnect', reason => {
        if (reason === 'io client disconnect') return
        // the server closed this connection (kicked, or the same player joined from elsewhere): no auto-reconnect
        if (reason === 'io server disconnect') {
          this.status = 'error'
          this.error ??= 'ห้องตัดการเชื่อมต่อ (อาจมีการเข้าห้องด้วยตัวตนนี้จากที่อื่น)'
          this.room = null
          return
        }
        this.status = 'reconnecting'
      })

      return new Promise((resolve, reject) => {
        let first = true
        socket.on('connect', async () => {
          try {
            const res = await join()
            if (!res.ok) throw new Error(res.error)
            if (this.playerTest && res.state.isGm) throw new Error('ให้ GM เปิดโต๊ะก่อน แล้วลองเข้าร่วมอีกครั้ง')
            this.room = res.state
            this.status = 'connected'
            this.syncMapImage()
            if (first) { first = false; resolve() }
          } catch (err) {
            this.status = 'error'
            this.error = err.message
            if (first) { first = false; this.disconnect(); reject(err) }
          }
        })
        socket.on('connect_error', err => {
          if (!first) return
          first = false
          this.status = 'error'
          this.error = `เชื่อมต่อ ${url} ไม่ได้ (${err.message})`
          this.disconnect()
          reject(new Error(this.error))
        })
      })
    },

    disconnect () {
      if (socket) {
        socket.removeAllListeners()
        socket.io.removeAllListeners()
        socket.disconnect()
        socket = null
      }
      this.room = null
      if (this.status !== 'error') this.status = 'idle'
    },

    /** Fetch the room's uploaded map image when it changes (the state only carries its id). */
    async syncMapImage () {
      const id = this.room?.map?.artwork === 'custom' ? this.room.map.custom?.id : null
      if (!id || this.mapImage.id === id || mapImageLoading === id || !socket?.connected) return
      mapImageLoading = id
      try {
        const res = await socket.timeout(60000).emitWithAck('map-image', id)
        if (!res.ok || res.id !== id) return
        if (this.mapImage.url) URL.revokeObjectURL(this.mapImage.url)
        this.mapImage = { id, url: base64ToBlobUrl(res.mime, res.data) }
      } catch {
        // retried with the next state update
      } finally {
        if (mapImageLoading === id) mapImageLoading = null
      }
    },

    /** Send an action to the server. Throws with the server's (Thai) error message on failure. */
    async act (type, payload = {}) {
      if (!socket?.connected) throw new Error('ยังไม่ได้เชื่อมต่อห้อง')
      const res = await socket.timeout(8000).emitWithAck('action', { type, payload })
      if (!res.ok) throw new Error(res.error)
      return res.result
    },

    // ---- in-app hosting (Electron only) ----
    async host ({ port, roomName, password = '', resume = true }) {
      if (!window.dawnHost) throw new Error('การเปิดห้องใช้ได้ในแอป Electron เท่านั้น — ในเบราว์เซอร์ให้รัน npm run server')
      const res = await window.dawnHost.start({ port, roomName, password, resume })
      if (!res.ok) throw new Error(res.error)
      this.hosting = true
      this.hostLocked = Boolean(res.locked)
      this.hostAddresses = res.addresses ?? []
      this.profile.port = res.port
      this.saveProfile()
      await this.connect(`http://localhost:${res.port}`, { wantGm: true, password })
      return res
    },

    async stopHosting () {
      this.disconnect()
      if (window.dawnHost) await window.dawnHost.stop()
      this.hosting = false
      this.tunnel = { status: 'off', url: null, code: null, percent: 0, stage: null, error: null }
    },

    /** Summary of the host's autosave (null if none) — Electron only */
    async loadSaveInfo () {
      if (!window.dawnHost?.saveInfo) return null
      return window.dawnHost.saveInfo()
    },

    // ---- named save slots on the host (Electron only) ----
    async hostCall (method, ...args) {
      if (!window.dawnHost?.[method]) throw new Error('ช่องเซฟใช้ได้ในแอป Electron ของเจ้าของห้องเท่านั้น')
      const res = await window.dawnHost[method](...args)
      if (!res.ok) throw new Error(res.error)
      return res
    },
    async listSlots () { return (await this.hostCall('listSlots')).slots },
    saveSlot (name) { return this.hostCall('saveSlot', name) },
    loadSlot (file) { return this.hostCall('loadSlot', file) },
    deleteSlot (file) { return this.hostCall('deleteSlot', file) },

    async refreshHostStatus () {
      if (!window.dawnHost) return
      const s = await window.dawnHost.status()
      this.hosting = s.hosting
      this.hostLocked = Boolean(s.locked)
      this.hostAddresses = s.addresses
      if (s.tunnelUrl) Object.assign(this.tunnel, { status: 'on', url: s.tunnelUrl, code: s.tunnelCode, error: null })
      else if (this.tunnel.status === 'on') this.tunnel.status = 'off'
    },

    /** Open a public link (Cloudflare Quick Tunnel) so friends can join over the internet. */
    async startTunnel () {
      if (!window.dawnHost?.startTunnel) throw new Error('ลิงก์ออนไลน์ใช้ได้ในแอป Electron เท่านั้น')
      this.tunnel = { status: 'starting', url: null, code: null, percent: 0, stage: 'prepare', error: null }
      tunnelUnsub?.()
      tunnelUnsub = window.dawnHost.onTunnelProgress(p => {
        if (p.stage === 'closed') {
          this.tunnel = { status: 'off', url: null, code: null, percent: 0, stage: null, error: 'ลิงก์ออนไลน์ถูกปิด' }
          return
        }
        this.tunnel.stage = p.stage
        if (p.percent !== undefined) this.tunnel.percent = p.percent
      })
      try {
        const res = await window.dawnHost.startTunnel()
        if (!res.ok) throw new Error(res.error)
        Object.assign(this.tunnel, { status: 'on', url: res.url, code: res.code, error: null })
        return res
      } catch (err) {
        Object.assign(this.tunnel, { status: 'error', error: err.message })
        throw err
      } finally {
        // keep listening for 'closed' only while the tunnel is on
        if (this.tunnel.status !== 'on') { tunnelUnsub?.(); tunnelUnsub = null }
      }
    },

    async stopTunnel () {
      tunnelUnsub?.()
      tunnelUnsub = null
      if (window.dawnHost?.stopTunnel) await window.dawnHost.stopTunnel()
      this.tunnel = { status: 'off', url: null, code: null, percent: 0, stage: null, error: null }
    }
  }
})

if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useSessionStore, import.meta.hot))

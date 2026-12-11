// Walls, doors and dynamic lighting. The GM draws walls along grid lines; players may open/close
// unlocked doors next to their own tokens. Visibility itself is computed in Room.visionBits.
import { MAX_WALLS, distanceToWall, sanitizeLighting } from '../../src/game/vision.js'
import { clampInt } from '../../src/game/rules.js'
import { fail, uid } from '../util.js'

// how far (in cells, from the token's edge) a player can reach a door
const DOOR_REACH = 1

function sanitizeWall (w, cols, rows) {
  if (!w || typeof w !== 'object') return null
  const p = {
    x1: clampInt(w.x1, 0, cols), y1: clampInt(w.y1, 0, rows),
    x2: clampInt(w.x2, 0, cols), y2: clampInt(w.y2, 0, rows)
  }
  if (p.x1 === p.x2 && p.y1 === p.y2) return null
  const door = Boolean(w.door)
  return {
    id: typeof w.id === 'string' && /^[\w-]{1,40}$/.test(w.id) ? w.id : uid('w'),
    ...p,
    door,
    open: door && Boolean(w.open),
    locked: door && Boolean(w.locked)
  }
}

export function sanitizeWalls (list, cols, rows) {
  const out = []
  const ids = new Set()
  for (const w of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_WALLS) break
    const s = sanitizeWall(w, cols, rows)
    if (!s) continue
    if (ids.has(s.id)) s.id = uid('w')
    ids.add(s.id)
    out.push(s)
  }
  return out
}

const getWall = (room, id) => room.state.walls.find(w => w.id === id) ?? fail('ไม่พบกำแพง')

export const wallActions = {
  /** Add one wall/door ({x1,y1,x2,y2,door}) or a chain ({segments:[...]}). */
  'wall:add' (pid, p = {}) {
    const { cols, rows } = this.state.map
    const list = sanitizeWalls(Array.isArray(p.segments) ? p.segments.map(s => ({ ...s, door: s.door ?? p.door })) : [p], cols, rows)
      .map(w => ({ ...w, id: uid('w') }))
    if (!list.length) fail('กำแพงต้องมีความยาว')
    if (this.state.walls.length + list.length > MAX_WALLS) fail(`วางกำแพงได้สูงสุด ${MAX_WALLS} เส้น`)
    this.state.walls.push(...list)
    this.wallsChanged()
    return { ids: list.map(w => w.id) }
  },

  'wall:remove' (pid, { id }) {
    getWall(this, id)
    this.state.walls = this.state.walls.filter(w => w.id !== id)
    this.wallsChanged()
  },

  'wall:update' (pid, { id, patch = {} }) {
    const w = getWall(this, id)
    if (patch.door !== undefined) w.door = Boolean(patch.door)
    if (patch.open !== undefined) w.open = Boolean(patch.open)
    if (patch.locked !== undefined) w.locked = Boolean(patch.locked)
    if (!w.door) Object.assign(w, { open: false, locked: false })
    this.wallsChanged()
  },

  'wall:clear' () {
    this.state.walls = []
    this.wallsChanged()
  },

  'lighting:set' (pid, patch = {}) {
    this.state.settings.lighting = sanitizeLighting({ ...this.state.settings.lighting, ...patch })
    this.system(this.state.settings.lighting.enabled ? '🕯️ เปิดระบบแสงและการมองเห็น' : '☀️ ปิดระบบแสงและการมองเห็น')
  },

  /** Open/close a door. Players: only unlocked doors within reach of one of their tokens. */
  'door:toggle' (pid, { id }) {
    const w = getWall(this, id)
    if (!w.door) fail('นี่ไม่ใช่ประตู')
    if (!this.isGm(pid)) {
      if (this.state.scene.points.some(p => p.doorId === id && !p.done)) fail('เปิดประตูนี้ผ่านจุดโต้ตอบฉาก')
      if (w.locked) fail('ประตูถูกล็อก')
      const near = Object.values(this.state.tokens).some(t => {
        if (t.ownerId !== pid || t.down) return false
        const s = t.size ?? 1
        return distanceToWall(t.x + s / 2, t.y + s / 2, w) <= s / 2 + DOOR_REACH
      })
      if (!near) fail('ต้องยืนติดประตูก่อนจึงจะเปิดได้')
    }
    w.open = !w.open
    this.wallsChanged()
    return { open: w.open }
  }
}

for (const k of ['wall:add', 'wall:remove', 'wall:update', 'wall:clear', 'lighting:set']) wallActions[k].gmOnly = true

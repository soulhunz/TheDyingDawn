// Fog of war: the GM paints revealed cells; players only receive tokens on revealed cells (Room.viewFor).
import { encodeFog, fillFog, setCell } from '../../src/game/fog.js'
import { fail } from '../util.js'

function paint (room, cells, on) {
  if (!Array.isArray(cells) || !cells.length) fail('ยังไม่ได้เลือกช่อง')
  const { cols, rows } = room.state.map
  const bits = room.fogBits()
  for (const c of cells.slice(0, cols * rows)) {
    const x = Array.isArray(c) ? c[0] : NaN
    const y = Array.isArray(c) ? c[1] : NaN
    if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < cols && y < rows) setCell(bits, cols, x, y, on)
  }
  room.state.fog.revealed = encodeFog(bits)
}

export const fogActions = {
  'fog:set' (pid, { enabled }) {
    this.state.fog.enabled = Boolean(enabled)
    this.system(this.state.fog.enabled ? '🌫️ หมอกปกคลุมแผนที่' : '☀️ หมอกจางหายไป')
  },

  'fog:reveal' (pid, { cells }) { paint(this, cells, true) },

  'fog:hide' (pid, { cells }) { paint(this, cells, false) },

  /** Cover the whole map again (revealed=false) or clear all fog (revealed=true). */
  'fog:reset' (pid, { revealed = false } = {}) {
    const { cols, rows } = this.state.map
    this.state.fog.revealed = fillFog(cols, rows, Boolean(revealed))
  }
}

for (const fn of Object.values(fogActions)) fn.gmOnly = true

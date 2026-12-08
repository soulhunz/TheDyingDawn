// Dynamic lighting on the grid, shared by the server (authoritative: decides which tokens each player
// receives) and the client (drawing). Walls run along grid lines between vertices (0..cols, 0..rows);
// a cell is seen when a ray from the viewer's eye reaches the cell without crossing a blocking wall,
// within sight range, and the cell is lit (ambient light, a light source, or the viewer's darkvision).
// Visible cells use the fog-of-war bitset format (src/game/fog.js).
import { getCell, setCell } from './fog.js'
import { clampInt } from './rules.js'

export const MAX_WALLS = 600
export const MAX_RANGE = 60
export const AMBIENT_LEVELS = ['light', 'dark']

const EPS = 1e-9
// center + inset corners: peeking past a corner shows the cell, walls on the cell edge hide it
const SAMPLES = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]

export const blocking = walls => walls.filter(w => !w.door || !w.open)

/** Does the segment a->b cross wall w? Touching at a/b doesn't count; touching a wall end does. */
function crosses (ax, ay, bx, by, w) {
  const rx = bx - ax
  const ry = by - ay
  const sx = w.x2 - w.x1
  const sy = w.y2 - w.y1
  const den = rx * sy - ry * sx
  if (Math.abs(den) < EPS) return false
  const qx = w.x1 - ax
  const qy = w.y1 - ay
  const t = (qx * sy - qy * sx) / den
  const u = (qx * ry - qy * rx) / den
  return t > EPS && t < 1 - EPS && u >= -EPS && u <= 1 + EPS
}

export function hasLineOfSight (ax, ay, bx, by, walls) {
  for (const w of walls) if (crosses(ax, ay, bx, by, w)) return false
  return true
}

/** True when a straight move between two token centers would pass through a closed wall/door. */
export function moveBlocked (from, to, walls) {
  const s = from.size ?? 1
  return !hasLineOfSight(from.x + s / 2, from.y + s / 2, to.x + s / 2, to.y + s / 2, blocking(walls))
}

export function distanceToWall (px, py, w) {
  const sx = w.x2 - w.x1
  const sy = w.y2 - w.y1
  const len2 = sx * sx + sy * sy
  const t = len2 ? Math.max(0, Math.min(1, ((px - w.x1) * sx + (py - w.y1) * sy) / len2)) : 0
  return Math.hypot(px - (w.x1 + t * sx), py - (w.y1 + t * sy))
}

const eyeOf = t => ({ x: t.x + (t.size ?? 1) / 2, y: t.y + (t.size ?? 1) / 2 })

function cellSeenFrom (eye, x, y, walls) {
  return SAMPLES.some(([sx, sy]) => hasLineOfSight(eye.x, eye.y, x + sx, y + sy, walls))
}

/** Walls whose bounding box comes within `range` cells of a point (cheap pre-filter). */
function wallsNear (walls, p, range) {
  if (!Number.isFinite(range)) return walls
  return walls.filter(w => Math.min(w.x1, w.x2) <= p.x + range && Math.max(w.x1, w.x2) >= p.x - range &&
    Math.min(w.y1, w.y2) <= p.y + range && Math.max(w.y1, w.y2) >= p.y - range)
}

/**
 * Cells seen by any of the viewers.
 * @param {{cols:number, rows:number, walls:object[], ambient:'light'|'dark',
 *   viewers:{x,y,size,sight,darkvision}[], lights:{x,y,size,light}[]}} p
 *   sight 0 = unlimited; darkvision/light are radii in cells.
 * @returns {Uint8Array} fog-format bitset
 */
export function computeVision ({ cols, rows, walls = [], ambient = 'light', viewers = [], lights = [] }) {
  const bits = new Uint8Array(Math.ceil((cols * rows) / 8))
  const block = blocking(walls)
  const lit = new Map()
  const sources = lights.filter(l => l.light > 0).map(l => {
    const eye = eyeOf(l)
    const r = l.light + (l.size ?? 1) / 2
    return { eye, r, walls: wallsNear(block, eye, r + 1) }
  })
  const isLit = (x, y) => {
    const i = y * cols + x
    if (!lit.has(i)) {
      lit.set(i, sources.some(s => Math.hypot(x + 0.5 - s.eye.x, y + 0.5 - s.eye.y) <= s.r && cellSeenFrom(s.eye, x, y, s.walls)))
    }
    return lit.get(i)
  }

  for (const v of viewers) {
    const size = v.size ?? 1
    // a token always knows the cells it stands on
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) if (v.x + dx < cols && v.y + dy < rows) setCell(bits, cols, v.x + dx, v.y + dy, true)
    }
    const eye = eyeOf(v)
    const range = v.sight > 0 ? v.sight + size / 2 : Infinity
    const dark = v.darkvision > 0 ? v.darkvision + size / 2 : 0
    const near = wallsNear(block, eye, range + 1)
    const x0 = Number.isFinite(range) ? Math.max(0, Math.floor(eye.x - range)) : 0
    const x1 = Number.isFinite(range) ? Math.min(cols - 1, Math.ceil(eye.x + range)) : cols - 1
    const y0 = Number.isFinite(range) ? Math.max(0, Math.floor(eye.y - range)) : 0
    const y1 = Number.isFinite(range) ? Math.min(rows - 1, Math.ceil(eye.y + range)) : rows - 1
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (getCell(bits, cols, x, y)) continue
        const d = Math.hypot(x + 0.5 - eye.x, y + 0.5 - eye.y)
        if (d > range) continue
        if (ambient !== 'light' && d > dark && !isLit(x, y)) continue
        if (cellSeenFrom(eye, x, y, near)) setCell(bits, cols, x, y, true)
      }
    }
  }
  return bits
}

/** Walls with a visible cell next to them (what a player may know about); `bits` = visible cells. */
export function wallsSeen (walls, bits, cols, rows) {
  const on = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && getCell(bits, cols, x, y) === 1
  return walls.filter(w => {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
    if (!len) return false
    const nx = -(w.y2 - w.y1) / len / 2
    const ny = (w.x2 - w.x1) / len / 2
    const steps = Math.ceil(len)
    for (let k = 0; k < steps; k++) {
      const f = (k + 0.5) / steps
      const mx = w.x1 + (w.x2 - w.x1) * f
      const my = w.y1 + (w.y2 - w.y1) * f
      if (on(Math.floor(mx + nx), Math.floor(my + ny)) || on(Math.floor(mx - nx), Math.floor(my - ny))) return true
    }
    return false
  })
}

export function sanitizeLighting (l) {
  return {
    enabled: Boolean(l?.enabled),
    ambient: AMBIENT_LEVELS.includes(l?.ambient) ? l.ambient : 'light',
    // party members see what any player-controlled token sees
    shared: l?.shared !== false
  }
}

/** Token vision fields: sight 0 = unlimited. */
export const sanitizeTokenVision = t => ({
  sight: clampInt(t?.sight ?? 0, 0, MAX_RANGE),
  darkvision: clampInt(t?.darkvision ?? 0, 0, MAX_RANGE),
  light: clampInt(t?.light ?? 0, 0, MAX_RANGE)
})

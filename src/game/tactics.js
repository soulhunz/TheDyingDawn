import { blocking, hasLineOfSight, moveBlocked } from './vision.js'

const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]
export const cellKey = (x, y) => `${x},${y}`

export const attackRange = skill => skill ? (skill.range ?? 6) : 1
export const skillRadius = skill => skill?.radius ?? 0

export function skillArea (map, walls, center, radius) {
  const cells = new Set()
  if (!center || !radius) return cells
  const solid = blocking(walls)
  for (let y = Math.max(0, center.y - radius); y <= Math.min(map.rows - 1, center.y + radius); y++) {
    for (let x = Math.max(0, center.x - radius); x <= Math.min(map.cols - 1, center.x + radius); x++) {
      if (hasLineOfSight(center.x + .5, center.y + .5, x + .5, y + .5, solid)) cells.add(cellKey(x, y))
    }
  }
  return cells
}

export function attackCells (map, walls, attacker, skill) {
  const range = attackRange(skill)
  const reached = new Set()
  const solidWalls = blocking(walls)
  const size = attacker.size ?? 1
  for (let y = attacker.y; y < attacker.y + size; y++) {
    for (let x = attacker.x; x < attacker.x + size; x++) {
      for (let ty = Math.max(0, y - range); ty < Math.min(map.rows, y + range + 1); ty++) {
        for (let tx = Math.max(0, x - range); tx < Math.min(map.cols, x + range + 1); tx++) {
          const key = cellKey(tx, ty)
          if (!reached.has(key) && hasLineOfSight(x + .5, y + .5, tx + .5, ty + .5, solidWalls)) reached.add(key)
        }
      }
    }
  }
  return reached
}

export function canTargetAttack (attacker, target, skill, cells) {
  if (!target || skill?.kind === 'passive' || (attacker.id === target.id && skill?.kind !== 'support')) return false
  const size = target.size ?? 1
  for (let y = target.y; y < target.y + size; y++) {
    for (let x = target.x; x < target.x + size; x++) {
      if (cells.has(cellKey(x, y))) return true
    }
  }
  return false
}

function coverOnRay (terrain, attacker, x, y, tx, ty) {
  const dx = Math.abs(tx - x)
  const dy = Math.abs(ty - y)
  const sx = Math.sign(tx - x)
  const sy = Math.sign(ty - y)
  const size = attacker.size ?? 1
  let stepsX = 0
  let stepsY = 0
  while (x !== tx || y !== ty) {
    const nextX = (2 * stepsX + 1) * dy
    const nextY = (2 * stepsY + 1) * dx
    if (nextX <= nextY) { x += sx; stepsX++ }
    if (nextY <= nextX) { y += sy; stepsY++ }
    const insideAttacker = x >= attacker.x && y >= attacker.y && x < attacker.x + size && y < attacker.y + size
    if (!insideAttacker && terrain?.[cellKey(x, y)] === 'cover') return true
  }
  return false
}

export function attackCoverBonus (map, walls, attacker, target, skill) {
  if (!target || skill?.kind === 'support' || attacker.id === target.id) return 0
  const solid = blocking(walls)
  const range = attackRange(skill)
  let covered = false
  for (let y = attacker.y; y < attacker.y + (attacker.size ?? 1); y++) {
    for (let x = attacker.x; x < attacker.x + (attacker.size ?? 1); x++) {
      for (let ty = target.y; ty < target.y + (target.size ?? 1); ty++) {
        for (let tx = target.x; tx < target.x + (target.size ?? 1); tx++) {
          if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) > range ||
              !hasLineOfSight(x + .5, y + .5, tx + .5, ty + .5, solid)) continue
          if (!coverOnRay(map.terrain, attacker, x, y, tx, ty)) return 0
          covered = true
        }
      }
    }
  }
  return covered ? 2 : 0
}

export function walkBudget (token, combat, speed) {
  if (!combat?.active) return Math.max(0, speed)
  if (combat.currentTokenId !== token.id || combat.moveUsed > 0) return 0
  return Math.max(0, speed)
}

export function walkStepCost (map, token, destination) {
  const size = token.size ?? 1
  for (let y = destination.y; y < destination.y + size; y++) {
    for (let x = destination.x; x < destination.x + size; x++) {
      if (map.terrain?.[cellKey(x, y)] === 'difficult') return 2
    }
  }
  return 1
}

export function canPlaceToken (map, tokens, { x, y }) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 &&
    x < map.cols && y < map.rows && map.terrain?.[cellKey(x, y)] !== 'blocked' &&
    !tokens.some(token => x >= token.x && y >= token.y && x < token.x + (token.size ?? 1) && y < token.y + (token.size ?? 1))
}

export function walkRules ({ map, walls, tokens, token }) {
  const size = token.size ?? 1
  const occupied = new Set()
  for (const other of tokens) {
    if (other.id === token.id) continue
    const footprint = other.size ?? 1
    for (let y = other.y; y < other.y + footprint; y++) {
      for (let x = other.x; x < other.x + footprint; x++) occupied.add(cellKey(x, y))
    }
  }
  function fits (x, y) {
    if (x < 0 || y < 0 || x + size > map.cols || y + size > map.rows) return false
    for (let cy = y; cy < y + size; cy++) {
      for (let cx = x; cx < x + size; cx++) {
        const key = cellKey(cx, cy)
        if (map.terrain?.[key] === 'blocked' || occupied.has(key)) return false
      }
    }
    return true
  }
  function crossesWall (from, to) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (moveBlocked({ x: from.x + x, y: from.y + y }, { x: to.x + x, y: to.y + y }, walls)) return true
      }
    }
    return false
  }
  return (from, to) => {
    if (!Number.isInteger(to?.x) || !Number.isInteger(to?.y)) return false
    const dx = to.x - from.x
    const dy = to.y - from.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1 || !fits(to.x, to.y) || crossesWall(from, to)) return false
    if (!dx || !dy) return true
    const sideX = { x: to.x, y: from.y }
    const sideY = { x: from.x, y: to.y }
    return fits(sideX.x, sideX.y) && fits(sideY.x, sideY.y) &&
      !crossesWall(from, sideX) && !crossesWall(from, sideY) &&
      !crossesWall(sideX, to) && !crossesWall(sideY, to)
  }
}

export function reachableCells (token, budget, canStep, stepCost = () => 1) {
  const start = { x: token.x, y: token.y, distance: 0, previous: null }
  const reached = new Map([[cellKey(start.x, start.y), start]])
  const buckets = Array.from({ length: budget + 1 }, () => [])
  buckets[0].push(start)
  for (let distance = 0; distance < budget; distance++) {
    for (const from of buckets[distance]) {
      if (reached.get(cellKey(from.x, from.y)) !== from) continue
      for (const [dx, dy] of STEPS) {
        const next = { x: from.x + dx, y: from.y + dy, previous: from }
        const key = cellKey(next.x, next.y)
        next.distance = distance + stepCost(next)
        if (next.distance > budget || (reached.get(key)?.distance ?? Infinity) <= next.distance || !canStep(from, next)) continue
        reached.set(key, next)
        buckets[next.distance].push(next)
      }
    }
  }
  reached.delete(cellKey(start.x, start.y))
  return reached
}

export function routeTo (cell) {
  const route = []
  for (let step = cell; step?.previous; step = step.previous) route.push({ x: step.x, y: step.y })
  return route.reverse()
}

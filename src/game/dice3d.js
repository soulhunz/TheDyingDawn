// Builds forced-result notation for @3d-dice/dice-box-threejs from server-decided faces,
// so the physics dice always land on the authoritative values.

export const DICE3D_SIDES = [2, 3, 4, 6, 8, 10, 12, 20, 100]
export const DICE3D_MAX = 12

// d100 is shown as a tens die (10..100, "00" = 100) plus a d10 (1..10, "0" = 10)
function physicalDice ({ sides, value }) {
  if (sides !== 100) return [{ type: `d${sides}`, value }]
  const tens = Math.floor(value / 10) % 10
  const units = value % 10
  return [
    { type: 'd100', value: tens === 0 ? 100 : tens * 10 },
    { type: 'd10', value: units === 0 ? 10 : units }
  ]
}

export function diceNotation (faces) {
  if (!Array.isArray(faces) || !faces.length) return null
  const groups = new Map()
  let count = 0
  for (const f of faces) {
    if (!DICE3D_SIDES.includes(f?.sides) || !Number.isInteger(f.value) || f.value < 1 || f.value > f.sides) return null
    for (const d of physicalDice(f)) {
      if (!groups.has(d.type)) groups.set(d.type, [])
      groups.get(d.type).push(d.value)
      count++
    }
  }
  if (count > DICE3D_MAX) return null
  const sets = [...groups].map(([type, values]) => `${values.length}${type}`)
  const values = [...groups.values()].flat()
  return `${sets.join('+')}@${values.join(',')}`
}

// Dice expression parser/roller shared by client and server.
// Supports: d20, 2d6+3, 4d6kh3 (keep highest), 2d20kl1 (keep lowest), 1d8+1d6-1

const MAX_DICE = 100
const MAX_SIDES = 1000
const DIE_RE = /^(\d*)d(\d+)(?:(kh|kl)(\d+))?$/i
const NUM_RE = /^\d+$/

export function defaultRng () {
  return Math.random()
}

export function rollDie (sides, rng = defaultRng) {
  return Math.floor(rng() * sides) + 1
}

/**
 * Parse a dice expression into signed terms. Throws on invalid input.
 * @returns {{sign:number, count?:number, sides?:number, keep?:'kh'|'kl', keepN?:number, value?:number}[]}
 */
export function parseDice (expr) {
  const clean = String(expr ?? '').replace(/\s+/g, '').toLowerCase()
  if (!clean) throw new Error('ไม่มีสูตรทอยเต๋า')
  if (clean.length > 60) throw new Error('สูตรทอยเต๋ายาวเกินไป')

  const raw = clean.match(/[+-]?[^+-]+/g)
  if (!raw || raw.join('') !== clean) throw new Error(`สูตรไม่ถูกต้อง: ${expr}`)

  let totalDice = 0
  return raw.map(token => {
    const sign = token.startsWith('-') ? -1 : 1
    const body = token.replace(/^[+-]/, '')

    const die = DIE_RE.exec(body)
    if (die) {
      const count = die[1] === '' ? 1 : Number(die[1])
      const sides = Number(die[2])
      if (count < 1 || sides < 2) throw new Error(`สูตรไม่ถูกต้อง: ${token}`)
      if (sides > MAX_SIDES) throw new Error(`ลูกเต๋าหน้ามากเกินไป: d${sides}`)
      totalDice += count
      if (totalDice > MAX_DICE) throw new Error(`ทอยได้ไม่เกิน ${MAX_DICE} ลูก`)
      const term = { sign, count, sides }
      if (die[3]) {
        const keepN = Number(die[4])
        if (keepN < 1 || keepN > count) throw new Error(`จำนวนที่เก็บไม่ถูกต้อง: ${token}`)
        term.keep = die[3]
        term.keepN = keepN
      }
      return term
    }

    if (NUM_RE.test(body)) return { sign, value: Number(body) }
    throw new Error(`สูตรไม่ถูกต้อง: ${token}`)
  })
}

/**
 * Roll an expression.
 * @param {string} expr
 * @param {{rng?:Function, crit?:boolean}} opts crit doubles the number of dice rolled (not flat bonuses)
 */
export function roll (expr, { rng = defaultRng, crit = false } = {}) {
  const terms = parseDice(expr)
  let total = 0
  const parts = terms.map(t => {
    if (t.value !== undefined) {
      total += t.sign * t.value
      return { sign: t.sign, value: t.value, text: String(t.value) }
    }
    const count = crit ? t.count * 2 : t.count
    const rolls = Array.from({ length: count }, () => rollDie(t.sides, rng))
    let kept = rolls
    if (t.keep) {
      const n = crit ? t.keepN * 2 : t.keepN
      const sorted = [...rolls].sort((a, b) => (t.keep === 'kh' ? b - a : a - b))
      kept = sorted.slice(0, n)
    }
    const value = kept.reduce((a, b) => a + b, 0)
    total += t.sign * value
    const label = `${count}d${t.sides}${t.keep ? t.keep + (crit ? t.keepN * 2 : t.keepN) : ''}`
    return { sign: t.sign, sides: t.sides, rolls, kept, value, text: `${label}[${rolls.join(',')}]` }
  })

  const text = parts
    .map((p, i) => (i === 0 ? (p.sign < 0 ? '-' : '') : (p.sign < 0 ? ' - ' : ' + ')) + p.text)
    .join('')

  return { expr: String(expr).replace(/\s+/g, ''), total, parts, text }
}

/**
 * Individual dice of one or more roll results, for rendering: [{ sides, value, kept }].
 * Dropped dice (kh/kl) have kept=false. Capped so a 100d6 roll doesn't flood the screen.
 */
export function diceFaces (results, limit = 24) {
  const out = []
  for (const r of [results].flat()) {
    for (const p of r?.parts ?? []) {
      if (!p.sides) continue
      const left = [...p.kept]
      for (const value of p.rolls) {
        const i = left.indexOf(value)
        if (i >= 0) left.splice(i, 1)
        out.push({ sides: p.sides, value, kept: i >= 0 })
      }
    }
  }
  return out.slice(0, limit)
}

/** Natural result of the first die of a single d20 roll (for crit/fumble checks). */
export function naturalD20 (result) {
  const first = result.parts.find(p => p.sides === 20)
  return first ? first.kept[0] : null
}

export function isValidDice (expr) {
  try {
    parseDice(expr)
    return true
  } catch {
    return false
  }
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { roll, parseDice, isValidDice, naturalD20 } from '../src/game/dice.js'
import {
  deriveCharacter, sanitizeCharacter, characterFromNovel, skillKind, tierNumber, rankNumber,
  levelFromXp, maxTierForLevel, skillDamageDice, isHealingSkill, newCharacter, playerCharacterError, RACE_TRAITS
} from '../src/game/rules.js'
import { normalizeRows, parseCsv, splitName } from '../src/game/sheet.js'
import { decodeFog, encodeFog, fillFog, resizeFog, getCell, setCell, isAreaRevealed } from '../src/game/fog.js'
import { computeVision, hasLineOfSight, moveBlocked, wallsSeen, blocking } from '../src/game/vision.js'
import { diceFaces } from '../src/game/dice.js'
import { diceNotation } from '../src/game/dice3d.js'

test('dice3d: notation forces the server-decided faces', () => {
  assert.equal(diceNotation([{ sides: 20, value: 17 }]), '1d20@17')
  assert.equal(
    diceNotation([{ sides: 20, value: 3 }, { sides: 6, value: 4 }, { sides: 20, value: 15 }]),
    '2d20+1d6@3,15,4'
  )
  assert.equal(diceNotation([{ sides: 100, value: 37 }]), '1d100+1d10@30,7')
  assert.equal(diceNotation([{ sides: 100, value: 100 }]), '1d100+1d10@100,10')
  assert.equal(diceNotation([{ sides: 100, value: 5 }]), '1d100+1d10@100,5')
  assert.equal(diceNotation([{ sides: 7, value: 3 }]), null)
  assert.equal(diceNotation(Array.from({ length: 13 }, () => ({ sides: 6, value: 1 }))), null)
  assert.equal(diceNotation([]), null)
})

test('vision: walls block sight and movement, open doors do not', () => {
  const wall = { x1: 5, y1: 0, x2: 5, y2: 10 }
  assert.equal(hasLineOfSight(2.5, 2.5, 7.5, 2.5, [wall]), false)
  assert.equal(hasLineOfSight(2.5, 2.5, 4.5, 8.5, [wall]), true)
  const door = { ...wall, door: true, open: true }
  assert.equal(blocking([door]).length, 0)
  assert.equal(moveBlocked({ x: 2, y: 2 }, { x: 7, y: 2 }, [wall]), true)
  assert.equal(moveBlocked({ x: 2, y: 2 }, { x: 7, y: 2 }, [door]), false)

  const bits = computeVision({ cols: 10, rows: 10, walls: [wall], viewers: [{ x: 2, y: 2 }] })
  assert.equal(getCell(bits, 10, 4, 2), 1)
  assert.equal(getCell(bits, 10, 7, 2), 0, 'behind the wall')
  assert.equal(getCell(bits, 10, 4, 9), 1)
})

test('vision: darkness, light sources, darkvision and sight range', () => {
  const base = { cols: 20, rows: 10, ambient: 'dark' }
  let bits = computeVision({ ...base, viewers: [{ x: 2, y: 2 }] })
  assert.equal(getCell(bits, 20, 2, 2), 1, 'own cell always known')
  assert.equal(getCell(bits, 20, 3, 2), 0, 'dark without light')

  bits = computeVision({ ...base, viewers: [{ x: 2, y: 2, darkvision: 2 }] })
  assert.equal(getCell(bits, 20, 4, 2), 1)
  assert.equal(getCell(bits, 20, 6, 2), 0)

  // a torch far away lights its area, which the viewer can see from the dark
  bits = computeVision({ ...base, viewers: [{ x: 2, y: 2 }], lights: [{ x: 12, y: 2, light: 2 }] })
  assert.equal(getCell(bits, 20, 13, 2), 1)
  assert.equal(getCell(bits, 20, 8, 2), 0)
  // ...but not through a wall around the light
  bits = computeVision({ ...base, walls: [{ x1: 10, y1: 0, x2: 10, y2: 10 }], viewers: [{ x: 2, y: 2 }], lights: [{ x: 12, y: 2, light: 2 }] })
  assert.equal(getCell(bits, 20, 13, 2), 0)

  bits = computeVision({ cols: 20, rows: 10, viewers: [{ x: 0, y: 0, sight: 3 }] })
  assert.equal(getCell(bits, 20, 3, 0), 1)
  assert.equal(getCell(bits, 20, 6, 0), 0)
})

test('vision: walls are known only next to seen cells; dice faces mark dropped dice', () => {
  const bits = new Uint8Array(Math.ceil(100 / 8))
  setCell(bits, 10, 1, 1, true)
  const near = { id: 'a', x1: 2, y1: 0, x2: 2, y2: 3 }
  const far = { id: 'b', x1: 8, y1: 5, x2: 8, y2: 9 }
  assert.deepEqual(wallsSeen([near, far], bits, 10, 10).map(w => w.id), ['a'])

  const vals = [0, 0.99, 0.5, 0.2]
  let i = 0
  const r = roll('4d6kh3', { rng: () => vals[i++] })
  const faces = diceFaces(r)
  assert.equal(faces.length, 4)
  assert.deepEqual(faces.filter(f => !f.kept).map(f => f.value), [1])
})

// deterministic rng cycling through given values
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length] }

test('dice: parse and roll', () => {
  assert.equal(roll('2d6+3', { rng: () => 0.999 }).total, 15)
  assert.equal(roll('2d6+3', { rng: () => 0 }).total, 5)
  assert.equal(roll('d20-2', { rng: () => 0.5 }).total, 9)
  assert.equal(roll('4d6kh3', { rng: seq(0, 0.5, 0.999, 0.2) }).total, 4 + 6 + 2)
  assert.equal(roll('2d20kl1', { rng: seq(0.9, 0.1) }).total, 3)
  assert.equal(roll('1d8+1d6+2', { rng: () => 0.999 }).total, 16)
  assert.equal(roll('1d8+2', { rng: () => 0.999, crit: true }).total, 18) // dice doubled, flat not
  assert.equal(naturalD20(roll('1d20+5', { rng: () => 0.999 })), 20)
})

test('dice: rejects bad input', () => {
  for (const bad of ['', 'abc', '1d1', '101d6', 'd6kh9', '2d6++3', '1d1001', '5;rm']) {
    assert.equal(isValidDice(bad), false, bad)
  }
  assert.throws(() => parseDice('3x'))
})

test('rules: tiers, ranks, kinds, levels', () => {
  assert.equal(tierNumber('Tier 3 — จ้าวศาสตร์'), 3)
  assert.equal(rankNumber('Rank 1 (E) — สามัญ'), 1)
  assert.equal(rankNumber('Rank 5 (S) — มหันตภัย'), 5)
  assert.equal(skillKind('Active / Combat'), 'combat')
  assert.equal(skillKind('Ultimate / Awakening'), 'ultimate')
  assert.equal(skillKind('Passive / Racial'), 'passive')
  assert.equal(skillKind('Support / Utility'), 'support')
  assert.equal(levelFromXp(0), 1)
  assert.equal(levelFromXp(899), 2)
  assert.equal(levelFromXp(900), 3)
  assert.equal(maxTierForLevel(1), 1)
  assert.equal(maxTierForLevel(5), 3)
  assert.equal(skillDamageDice({ tier: 2, kind: 'combat' }, 3), '2d8+3')
  assert.equal(skillDamageDice({ tier: 1, kind: 'ultimate' }, 0), '2d8')
  assert.ok(isHealingSkill({ category: 'Support / Utility', name: 'x', effect: 'สร้างละอองน้ำสมานแผล' }))
})

test('rules: derived stats', () => {
  const c = { ...newCharacter(), source: 'SRC-AUR', abilities: { str: 16, dex: 14, con: 14, int: 8, wis: 10, cha: 10 } }
  const d = deriveCharacter(c)
  assert.equal(d.maxHp, 12) // d10 + 2
  assert.equal(d.ac, 12)
  assert.equal(d.weaponAttack, 5)
  assert.equal(d.weaponDamage, '1d8+3')
  const l5 = deriveCharacter({ ...c, level: 5 })
  assert.equal(l5.prof, 3)
  assert.equal(l5.maxHp, 12 + 4 * 8)
})

test('rules: sanitize clamps hostile input', () => {
  const s = sanitizeCharacter({ name: 'x'.repeat(100), level: 999, abilities: { str: 99 }, source: 'EVIL', raceId: '<b>', hp: 5000, color: 'red' })
  assert.equal(s.name.length, 40)
  assert.equal(s.level, 20)
  assert.equal(s.abilities.str, 30)
  assert.equal(s.source, 'SRC-AUR')
  assert.equal(s.raceId, 'RAC01')
  assert.equal(s.hp, deriveCharacter(s).maxHp)
  assert.equal(s.color, '#c8892b')
})

test('sheet snapshot: normalized and usable', async () => {
  const snap = JSON.parse(await readFile(new URL('../src/data/snapshot.json', import.meta.url), 'utf8'))
  const { races, skills, monsters, characters, powerSources } = snap.data
  assert.ok(races.length >= 5 && skills.length >= 20 && monsters.length >= 1)
  assert.deepEqual(powerSources.map(p => p.id).sort(), ['SRC-AUR', 'SRC-DIV', 'SRC-MNA', 'SRC-TEC', 'SRC-VOD'])
  for (const m of monsters) assert.ok(rankNumber(m.rank) >= 1)
  const ren = characters.find(c => c.id === 'ISL01-MC')
  const pc = characterFromNovel(ren, skills)
  assert.equal(pc.raceId, 'RAC01')
  assert.equal(pc.source, 'SRC-TEC')
  assert.ok(pc.skills.length > 0 && pc.skills.every(s => s.tier === 1))
})

test('rules: race bonuses, speed and skill slots', () => {
  const base = { ...newCharacter(), source: 'SRC-AUR', abilities: { str: 16, dex: 14, con: 14, int: 8, wis: 10, cha: 10 } }
  const human = deriveCharacter(base)
  const giant = deriveCharacter({ ...base, raceId: 'RAC06' })
  assert.equal(human.maxSkills, 4)
  assert.equal(human.speed, 6)
  assert.equal(giant.maxHp, human.maxHp + RACE_TRAITS.RAC06.hp)
  assert.equal(giant.speed, 5)
  assert.equal(giant.maxSkills, 3)
  assert.equal(deriveCharacter({ ...base, raceId: 'RAC11' }).ac, human.ac + 2)
  assert.equal(deriveCharacter({ ...base, raceId: 'RAC02' }).initiative, human.initiative + 2)
  for (let i = 1; i <= 20; i++) assert.ok(RACE_TRAITS[`RAC${String(i).padStart(2, '0')}`]?.note, `RAC${i} has a trait`)
})

test('rules: numeric tiers survive re-sanitizing; inventory is cleaned', () => {
  assert.equal(tierNumber(3), 3)
  assert.equal(tierNumber('2'), 2)
  const once = sanitizeCharacter({ level: 5, skills: [{ id: 'X', name: 'x', category: 'Active / Combat', tier: 'Tier 3' }] })
  assert.equal(sanitizeCharacter(once).skills[0].tier, 3)
  const inv = sanitizeCharacter({ inventory: [{ name: 'ยา', qty: 3 }, { name: '' }, { name: 'x'.repeat(99), qty: -4, id: '<b>' }] }).inventory
  assert.equal(inv.length, 2)
  assert.equal(inv[1].name.length, 60)
  assert.equal(inv[1].qty, 0)
  assert.match(inv[1].id, /^[\w-]+$/)
  assert.equal(playerCharacterError(sanitizeCharacter({ abilities: { str: 2 } }), { isNew: true }), 'ค่าสถานะเริ่มต้นต้องอยู่ระหว่าง 3–18')
  assert.equal(playerCharacterError(sanitizeCharacter({ abilities: { str: 2 } }), { isNew: false }), null, 'stats only checked on creation')
})

test('fog: bit packing, fill, resize and area checks', () => {
  const bits = decodeFog(fillFog(10, 7, false), 10, 7)
  assert.equal(bits.length, 9)
  setCell(bits, 10, 9, 6, true)
  setCell(bits, 10, 0, 0, true)
  const again = decodeFog(encodeFog(bits), 10, 7)
  assert.equal(getCell(again, 10, 9, 6), 1)
  assert.equal(getCell(again, 10, 8, 6), 0)
  assert.ok(isAreaRevealed(again, 10, 8, 5, 2), '2x2 token touching a revealed cell is visible')
  assert.ok(!isAreaRevealed(again, 10, 4, 4, 1))
  const all = decodeFog(fillFog(10, 7, true), 10, 7)
  assert.equal(getCell(all, 10, 5, 5), 1)
  const grown = decodeFog(resizeFog(encodeFog(bits), 10, 7, 12, 8), 12, 8)
  assert.equal(getCell(grown, 12, 9, 6), 1)
  assert.equal(getCell(grown, 12, 0, 0), 1)
  assert.equal(getCell(grown, 12, 10, 6), 0)
  assert.equal(decodeFog('%%not-base64%%', 4, 4).every(b => b === 0), true)
})

test('sheet: normalizeRows skips header and section rows', () => {
  const rows = parseCsv('"Race ID","Name"\n"RAC01","มนุษย์ (Humans)"\n"หัวข้อ",""\n')
  assert.deepEqual(normalizeRows('races', rows).map(r => r.id), ['RAC01'])
  assert.deepEqual(splitName('ประกายเพลิง (Ember Spark)'), { th: 'ประกายเพลิง', en: 'Ember Spark' })
})

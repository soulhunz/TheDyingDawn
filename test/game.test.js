import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { roll, parseDice, isValidDice, naturalD20 } from '../src/game/dice.js'
import {
  deriveCharacter, sanitizeCharacter, characterFromNovel, skillKind, tierNumber, rankNumber,
  levelFromXp, maxTierForLevel, skillDamageDice, isHealingSkill, newCharacter
} from '../src/game/rules.js'
import { normalizeRows, parseCsv, splitName } from '../src/game/sheet.js'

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

test('sheet: normalizeRows skips header and section rows', () => {
  const rows = parseCsv('"Race ID","Name"\n"RAC01","มนุษย์ (Humans)"\n"หัวข้อ",""\n')
  assert.deepEqual(normalizeRows('races', rows).map(r => r.id), ['RAC01'])
  assert.deepEqual(splitName('ประกายเพลิง (Ember Spark)'), { th: 'ประกายเพลิง', en: 'Ember Spark' })
})

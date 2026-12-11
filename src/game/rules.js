// Game rules: a light D&D-style ruleset mapped onto the Novel Master sheet
// (Races, Power_System sources, Skills tiers, Monster ranks).
import { activeCombatForm, combatAbilities, CHARACTER_CARD_STATS, FORM_SKILL_TYPES, MAX_CHARACTER_FORMS, MAX_FORM_SKILLS, skillGeometry } from './characterForms.js'

export const ABILITIES = [
  { key: 'str', th: 'พละกำลัง', short: 'STR' },
  { key: 'dex', th: 'ความว่องไว', short: 'DEX' },
  { key: 'con', th: 'ความอึด', short: 'CON' },
  { key: 'int', th: 'สติปัญญา', short: 'INT' },
  { key: 'wis', th: 'ญาณหยั่งรู้', short: 'WIS' },
  { key: 'cha', th: 'เสน่ห์/จิตตั้งมั่น', short: 'CHA' }
]

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]

// Each of the 5 power sources from the Power_System sheet acts as a "class".
export const SOURCES = {
  'SRC-MNA': { primary: 'int', hitDie: 6, icon: 'auto_awesome', color: '#4aa3c7', role: 'จอมเวท ระยะไกล' },
  'SRC-AUR': { primary: 'str', hitDie: 10, icon: 'SRC-AUR', color: '#d9734f', role: 'นักสู้ประชิด' },
  'SRC-DIV': { primary: 'wis', hitDie: 8, icon: 'brightness_7', color: '#e0c25a', role: 'นักบวช / ผู้รักษา' },
  'SRC-VOD': { primary: 'cha', hitDie: 8, icon: 'blur_on', color: '#9b4dca', role: 'ผู้บิดมิติ / ควบคุม' },
  'SRC-TEC': { primary: 'dex', hitDie: 8, icon: 'precision_manufacturing', color: '#c8892b', role: 'นักประดิษฐ์ / มือปืน' }
}

export const SKILL_PREFIX_TO_SOURCE = {
  MNA: 'SRC-MNA', AUR: 'SRC-AUR', DIV: 'SRC-DIV', VOD: 'SRC-VOD', TEC: 'SRC-TEC'
}

export const TIER_UNLOCK_LEVEL = { 1: 1, 2: 3, 3: 5, 4: 8, 5: 11 }
export const TIER_COST = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 8 }
export const TIER_DICE = { 1: '1d8', 2: '2d8', 3: '3d10', 4: '5d10', 5: '8d12' }
export const STARTING_SKILLS = 3
export const MAX_LEVEL = 20

// movement in grid cells per turn (used when the GM enforces combat movement)
export const BASE_SPEED = 6
export const MAX_TOKEN_SIZE = 4
export const MAX_INVENTORY = 30

// limits for characters created by players (the GM can change anything afterwards)
export const PLAYER_ABILITY_RANGE = [3, 18]
export const PLAYER_START_ARMOR_MAX = 2

// Small mechanical bonuses per race (Races sheet), derived from each race's traits/weaknesses.
// hp/ep/ac/init are flat bonuses, speed is cells per turn, skills = extra skill slots.
export const RACE_TRAITS = {
  RAC01: { skills: 1, note: 'ปรับตัวไว: สกิลเพิ่ม 1 ช่อง' },
  RAC02: { init: 2, note: 'ประสาทสัมผัสไว: Initiative +2' },
  RAC03: { hp: 3, speed: -1, note: 'ร่างแข็งแกร่ง: HP +3 · ความเร็ว -1' },
  RAC04: { init: 1, speed: 1, note: 'สัญชาตญาณสัตว์: Initiative +1 · ความเร็ว +1' },
  RAC05: { speed: 2, hp: -1, note: 'บินได้: ความเร็ว +2 · กระดูกเบา HP -1' },
  RAC06: { hp: 5, speed: -1, note: 'ร่างยักษ์: HP +5 · เคลื่อนไหวช้า ความเร็ว -1' },
  RAC07: { ac: 1, note: 'ร่างจักรกล: AC +1' },
  RAC08: { init: 2, note: 'แทรกตัวในเงา: Initiative +2' },
  RAC09: { ep: 2, hp: -1, note: 'ร่างกึ่งพลังงาน: EP +2 · HP -1' },
  RAC10: { ep: 2, note: 'พลังเวทพื้นฐานสูง: EP +2' },
  RAC11: { ac: 2, speed: -1, note: 'เปลือกแข็ง: AC +2 · ความเร็ว -1' },
  RAC12: { hp: 2, note: 'ไม่แก่ ไม่ป่วย: HP +2' },
  RAC13: { ep: 1, hp: 1, note: 'พลังโกลาหล: EP +1 · HP +1' },
  RAC14: { hp: 2, note: 'งอกอวัยวะใหม่: HP +2' },
  RAC15: { ep: 2, note: 'สายเลือดผู้พิทักษ์: EP +2' },
  RAC16: { hp: 2, ep: 1, note: 'ออร่าแห่งความตาย: HP +2 · EP +1' },
  RAC17: { ep: 2, ac: 1, note: 'พลังศักดิ์สิทธิ์: EP +2 · AC +1' },
  RAC18: { speed: 1, ep: 1, note: 'ร่างไร้ฟิสิกส์: ความเร็ว +1 · EP +1' },
  RAC19: { ac: 1, ep: 1, note: 'เทคโนโลยีล้ำยุค: AC +1 · EP +1' },
  RAC20: { hp: 3, ep: 2, note: 'สายเลือดมังกรแท้: HP +3 · EP +2' }
}

// XP needed to reach level index+1
export const XP_TABLE = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]

export const MONSTER_RANKS = {
  1: { label: 'D/E', hp: 12, ac: 12, atk: 3, dmg: '1d6+1', init: 1, xp: 50 },
  2: { label: 'C', hp: 30, ac: 13, atk: 5, dmg: '2d6+2', init: 2, xp: 200 },
  3: { label: 'B', hp: 65, ac: 15, atk: 7, dmg: '2d10+4', init: 3, xp: 700 },
  4: { label: 'A', hp: 130, ac: 17, atk: 9, dmg: '3d10+6', init: 4, xp: 2300 },
  5: { label: 'S', hp: 250, ac: 19, atk: 12, dmg: '4d12+8', init: 5, xp: 8000 }
}

export const MAP_THEMES = {
  dungeon: { th: 'ดันเจี้ยน', bg: '#1d1a17', grid: 'rgba(255,255,255,0.07)' },
  city: { th: 'นครเฟือง', bg: '#24201a', grid: 'rgba(200,137,43,0.14)' },
  sea: { th: 'ท้องทะเล', bg: '#0f2430', grid: 'rgba(120,200,255,0.10)' },
  desert: { th: 'ทะเลทรายเกลือ', bg: '#3a2f20', grid: 'rgba(255,230,180,0.10)' },
  rift: { th: 'รอยแยกมิติ', bg: '#1c1228', grid: 'rgba(180,120,255,0.13)' },
  forest: { th: 'ป่า', bg: '#152018', grid: 'rgba(140,220,140,0.10)' }
}

export const ISLAND_THEME = { ISL01: 'city', LND01: 'desert', RFT01: 'rift' }

/** Display initial for avatars: skips Thai leading vowels (เ แ โ ใ ไ) so "เรน" -> "ร". */
export function initialOf (name) {
  const chars = Array.from(String(name ?? '').trim())
  return chars.find(ch => !/[เ-ไ\s"'(]/.test(ch)) ?? '?'
}

export const mod = score => Math.floor((Number(score || 10) - 10) / 2)
export const fmtMod = n => (n >= 0 ? `+${n}` : `${n}`)
export const proficiency = level => 2 + Math.floor((clampInt(level, 1, MAX_LEVEL) - 1) / 4)

export function clampInt (v, min, max) {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

export function tierNumber (tier) {
  const s = String(tier ?? '')
  // sheet rows say "Tier 2 — ...", stored skill snapshots keep the plain number
  const m = /Tier\s*(\d)/i.exec(s) ?? /^\s*(\d)\s*$/.exec(s)
  return m ? clampInt(m[1], 1, 5) : 1
}

export function rankNumber (rank) {
  const m = /Rank\s*(\d)/i.exec(String(rank ?? ''))
  return m ? clampInt(m[1], 1, 5) : 1
}

/** combat | support | passive | ultimate */
export function skillKind (category) {
  const c = String(category ?? '').toLowerCase()
  if (c.startsWith('active') || c.includes('combat')) return 'combat'
  if (c.startsWith('ultimate') || c.includes('awakening')) return 'ultimate'
  if (c.startsWith('passive') || c.includes('racial')) return 'passive'
  return 'support'
}

const HEAL_RE = /(รักษา|สมาน|ฟื้นฟู|ฟื้นคืน|เยียวยา|heal|regenerat|restor)/i
export function isHealingSkill (skill) {
  if (skill?.id?.startsWith('form:')) return skill.mode === 'heal'
  return skillKind(skill?.category) === 'support' && HEAL_RE.test(`${skill?.name ?? ''} ${skill?.effect ?? ''}`)
}

export function levelFromXp (xp) {
  let level = 1
  for (let i = 0; i < XP_TABLE.length; i++) if (xp >= XP_TABLE[i]) level = i + 1
  return Math.min(level, MAX_LEVEL)
}

export function maxTierForLevel (level) {
  let tier = 1
  for (const [t, lvl] of Object.entries(TIER_UNLOCK_LEVEL)) if (level >= lvl) tier = Math.max(tier, Number(t))
  return tier
}

/** Snapshot of a skill row that gets stored on a character (so the server can resolve it). */
export function skillSnapshot (skill) {
  const tier = tierNumber(skill.tier)
  return {
    id: String(skill.id).slice(0, 20),
    name: String(skill.name ?? '').slice(0, 120),
    category: String(skill.category ?? '').slice(0, 60),
    source: String(skill.source ?? '').slice(0, 20),
    tier,
    ...skillGeometry(skill),
    effect: String(skill.effect ?? '').slice(0, 400),
    cost: String(skill.cost ?? '').slice(0, 300),
    kind: skillKind(skill.category)
  }
}

export function newCharacter () {
  return {
    id: null,
    ownerId: null,
    name: '',
    raceId: 'RAC01',
    subrace: '',
    source: 'SRC-AUR',
    level: 1,
    xp: 0,
    abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    armor: 0,
    skills: [],
    inventory: [],
    hp: null,
    ep: null,
    ultimateUsed: false,
    notes: '',
    novelRef: null,
    color: '#c8892b'
  }
}

/** Compute derived combat values from a character. */
export function deriveCharacter (c, { base = false } = {}) {
  const form = base ? null : activeCombatForm(c)
  const stats = form?.stats
  const level = clampInt(c.level, 1, MAX_LEVEL)
  const src = SOURCES[c.source] ?? SOURCES['SRC-AUR']
  const race = RACE_TRAITS[c.raceId] ?? {}
  const ab = base ? (c.abilities ?? {}) : combatAbilities(c)
  const conMod = mod(ab.con)
  const dexMod = mod(ab.dex)
  const strMod = mod(ab.str)
  const primaryMod = mod(ab[src.primary])
  const prof = stats?.proficiency == null ? proficiency(level) : clampInt(stats.proficiency, 0, 12)
  const perLevel = Math.floor(src.hitDie / 2) + 1 + conMod
  const maxHp = Math.max(1, src.hitDie + conMod + (level - 1) * Math.max(1, perLevel) + (race.hp ?? 0))
  const maxEp = Math.max(1, 2 + level * 2 + Math.max(0, primaryMod) + (race.ep ?? 0))
  const weaponMod = Math.max(strMod, dexMod)
  return {
    level,
    prof,
    primary: src.primary,
    primaryMod,
    maxHp: stats?.hp == null ? maxHp : clampInt(stats.hp, 1, 9999),
    maxEp,
    ac: stats?.ac == null ? 10 + dexMod + clampInt(c.armor ?? 0, 0, 10) + (race.ac ?? 0) : clampInt(stats.ac, 1, 40),
    initiative: stats?.initiative == null ? dexMod + (race.init ?? 0) : clampInt(stats.initiative, -20, 30),
    speed: stats?.speed == null ? Math.max(1, BASE_SPEED + (race.speed ?? 0)) : clampInt(stats.speed, 1, 30),
    passivePerception: stats?.passivePerception == null ? 10 + mod(ab.wis) : clampInt(stats.passivePerception, 0, 50),
    weaponAttack: prof + weaponMod,
    weaponDamage: `1d8${weaponMod ? fmtMod(weaponMod) : ''}`,
    skillAttack: prof + primaryMod,
    maxTier: maxTierForLevel(level),
    maxSkills: STARTING_SKILLS + level - 1 + (race.skills ?? 0),
    raceNote: race.note ?? ''
  }
}

/**
 * Rule checks for a (sanitized) character saved by a player. Returns a Thai error message or null.
 * Stats/armor are checked only on creation (players can't change them afterwards).
 */
export function playerCharacterError (c, { isNew = false, checkSkills = true } = {}) {
  const d = deriveCharacter(c, { base: true })
  if (checkSkills) {
    if (c.skills.length > d.maxSkills) return `เลือกสกิลได้สูงสุด ${d.maxSkills} สกิลที่เลเวล ${d.level}`
    const locked = c.skills.find(s => s.tier > d.maxTier)
    if (locked) return `สกิล ${locked.name} (Tier ${locked.tier}) ต้องเลเวล ${TIER_UNLOCK_LEVEL[locked.tier]} ขึ้นไป`
  }
  if (isNew) {
    const [lo, hi] = PLAYER_ABILITY_RANGE
    if (ABILITIES.some(({ key }) => c.abilities[key] < lo || c.abilities[key] > hi)) return `ค่าสถานะเริ่มต้นต้องอยู่ระหว่าง ${lo}–${hi}`
    if (c.armor > PLAYER_START_ARMOR_MAX) return `เกราะเริ่มต้นได้ไม่เกิน +${PLAYER_START_ARMOR_MAX} (GM ปรับเพิ่มให้ได้)`
  }
  return null
}

export function sanitizeInventory (list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_INVENTORY).map((it, i) => ({
    id: /^[\w-]{1,24}$/.test(it?.id) ? it.id : `i${i}`,
    name: String(it?.name ?? '').trim().slice(0, 60),
    qty: clampInt(it?.qty ?? 1, 0, 9999),
    note: String(it?.note ?? '').trim().slice(0, 200)
  })).filter(it => it.name)
}

export function skillDamageDice (skill, primaryMod = 0) {
  const tier = clampInt(skill.tier, 1, 5)
  let dice = TIER_DICE[tier]
  if (skill.kind === 'ultimate') {
    // ultimates hit harder: +50% dice
    const [n, s] = dice.split('d').map(Number)
    dice = `${Math.ceil(n * 1.5)}d${s}`
  }
  return primaryMod ? `${dice}${fmtMod(primaryMod)}` : dice
}

export function monsterStats (monster) {
  const rank = rankNumber(monster.rank)
  return { rank, ...MONSTER_RANKS[rank] }
}

/** NPC stat rank derived from the "Role" column in the Characters sheet. */
export function npcRank (role) {
  const r = String(role ?? '')
  if (/ตำนาน|legend/i.test(r)) return 5
  if (/World Leader|ผู้นำ|Global|จักรพรรดิ|ราชา|ราชินี/i.test(r)) return 4
  if (/Antagonist|บอส|ศัตรู|ขุนพล/i.test(r)) return 3
  return 2
}

/**
 * Build a playable character from a Characters-sheet row (pre-generated hero).
 * @param {object} row normalized character row
 * @param {object[]} allSkills normalized skills list
 */
export function characterFromNovel (row, allSkills) {
  const c = newCharacter()
  c.name = String(row.name ?? '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || row.name
  const race = /RAC\d{2}/.exec(row.raceInfo ?? '')
  if (race) c.raceId = race[0]
  c.subrace = String(row.raceInfo ?? '').split('/')[0].trim()
  c.novelRef = row.id

  const codes = [...String(row.abilities ?? '').matchAll(/\b(MNA|AUR|DIV|VOD|TEC)-\d{3}\b/g)].map(m => m[0])
  const counts = {}
  for (const code of codes) {
    const src = SKILL_PREFIX_TO_SOURCE[code.slice(0, 3)]
    counts[src] = (counts[src] ?? 0) + 1
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  if (best) c.source = best[0]

  const byId = new Map(allSkills.map(s => [s.id, s]))
  c.skills = [...new Set(codes)]
    .map(id => byId.get(id))
    .filter(s => s && tierNumber(s.tier) === 1)
    .slice(0, STARTING_SKILLS)
    .map(skillSnapshot)

  // put the source's primary ability first in the standard array
  const primary = SOURCES[c.source].primary
  const order = [primary, 'con', 'dex', 'str', 'wis', 'int', 'cha'].filter((k, i, a) => a.indexOf(k) === i)
  c.abilities = {}
  order.slice(0, 6).forEach((k, i) => { c.abilities[k] = STANDARD_ARRAY[i] })
  return c
}

export function validCharacterPortrait (value, full = false) {
  return typeof value === 'string' && value.length <= (full ? 32_000 : 12_000) &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)
}

export function sanitizeCharacterForms (input) {
  if (!Array.isArray(input)) return []
  const forms = []
  for (const form of input.slice(0, MAX_CHARACTER_FORMS)) {
    const name = typeof form?.name === 'string' ? form.name.trim().slice(0, 60) : ''
    if (!name || typeof form.id !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(form.id) ||
        forms.some(existing => existing.id === form.id)) continue
    const skills = Array.isArray(form.skills) ? form.skills.slice(0, MAX_FORM_SKILLS)
      .filter(skill => typeof skill?.name === 'string' && skill.name.trim())
      .map(skill => ({
        name: skill.name.trim().slice(0, 60),
        effect: typeof skill.effect === 'string' ? skill.effect.trim().slice(0, 600) : '',
        ...(FORM_SKILL_TYPES.some(type => type.value === skill.mode) ? { mode: skill.mode } : {}),
        ...(Number.isInteger(skill.tier) && skill.tier >= 1 && skill.tier <= 5 ? { tier: skill.tier } : {}),
        ...skillGeometry(skill)
      })) : []
    const profile = { id: form.id, name, skills }
    for (const [key, max] of Object.entries({
      race: 60, characterClass: 80, role: 80, proficiencies: 1200, equipment: 1200, background: 2000
    })) {
      if (typeof form[key] === 'string' && form[key].trim()) profile[key] = form[key].trim().slice(0, max)
    }
    if (Number.isInteger(form.level) && form.level >= 1 && form.level <= MAX_LEVEL) profile.level = form.level
    const stats = sanitizeFormNumbers(form.stats, CHARACTER_CARD_STATS, -99999, 99999)
    const abilities = sanitizeFormNumbers(form.abilities, ABILITIES, 1, 30)
    if (Object.keys(stats).length) profile.stats = stats
    if (Object.keys(abilities).length) profile.abilities = abilities
    if (validCharacterPortrait(form.portrait)) profile.portrait = form.portrait
    if (profile.portrait && validCharacterPortrait(form.fullPortrait, true)) profile.fullPortrait = form.fullPortrait
    forms.push(profile)
  }
  return forms
}

function sanitizeFormNumbers (values, fields, min, max) {
  return Object.fromEntries(fields
    .map(({ key }) => [key, values?.[key]])
    .filter(([, value]) => Number.isInteger(value) && value >= min && value <= max))
}

/** Sanitize a character coming from a client. Returns a clean object (no derived fields). */
export function sanitizeCharacter (input) {
  const base = newCharacter()
  const c = { ...base, ...(input && typeof input === 'object' ? input : {}) }
  const abilities = {}
  for (const { key } of ABILITIES) abilities[key] = clampInt(c.abilities?.[key] ?? 10, 1, 30)
  const level = clampInt(c.level, 1, MAX_LEVEL)
  const out = {
    id: c.id ? String(c.id).slice(0, 40) : null,
    ownerId: c.ownerId ? String(c.ownerId).slice(0, 64) : null,
    name: String(c.name ?? '').trim().slice(0, 40) || 'นักผจญภัยไร้นาม',
    raceId: /^RAC\d{2}$/.test(c.raceId) ? c.raceId : 'RAC01',
    subrace: String(c.subrace ?? '').slice(0, 60),
    source: SOURCES[c.source] ? c.source : 'SRC-AUR',
    level,
    xp: clampInt(c.xp, 0, 10_000_000),
    abilities,
    armor: clampInt(c.armor, 0, 10),
    skills: Array.isArray(c.skills) ? c.skills.slice(0, 30).map(skillSnapshot) : [],
    inventory: sanitizeInventory(c.inventory),
    hp: c.hp == null ? null : clampInt(c.hp, 0, 9999),
    ep: c.ep == null ? null : clampInt(c.ep, 0, 9999),
    ultimateUsed: Boolean(c.ultimateUsed),
    notes: String(c.notes ?? '').slice(0, 2000),
    novelRef: c.novelRef ? String(c.novelRef).slice(0, 30) : null,
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#c8892b'
  }
  if (validCharacterPortrait(c.portrait)) out.portrait = c.portrait
  if (out.portrait && validCharacterPortrait(c.fullPortrait, true)) out.fullPortrait = c.fullPortrait
  const forms = sanitizeCharacterForms(c.forms)
  if (forms.length) {
    out.forms = forms
    if (c.formsApproved === true) out.formsApproved = true
    if (forms.some(form => form.id === c.activeFormId)) out.activeFormId = c.activeFormId
  }
  const d = deriveCharacter(out)
  out.hp = out.hp == null ? d.maxHp : Math.min(out.hp, d.maxHp)
  out.ep = out.ep == null ? d.maxEp : Math.min(out.ep, d.maxEp)
  return out
}

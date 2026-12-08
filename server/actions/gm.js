// GM-only tools: table settings, secret campaign notes, kicking players and saved encounters.
import { isValidDice } from '../../src/game/dice.js'
import { BASE_SPEED, MAX_TOKEN_SIZE, clampInt } from '../../src/game/rules.js'
import { sanitizeLighting, sanitizeTokenVision } from '../../src/game/vision.js'
import { fail, str, uid } from '../util.js'

const MAX_ENCOUNTERS = 30
const MAX_ENCOUNTER_TOKENS = 40

export function sanitizeSettings (s) {
  return {
    enforceTurnMove: Boolean(s?.enforceTurnMove),
    speed: clampInt(s?.speed ?? BASE_SPEED, 1, 30),
    lighting: sanitizeLighting(s?.lighting)
  }
}

function sanitizeMember (m) {
  return {
    kind: m?.kind === 'npc' ? 'npc' : 'monster',
    name: str(m?.name, 40) || 'ศัตรู',
    refId: str(m?.refId, 20) || null,
    rank: m?.rank == null ? null : clampInt(m.rank, 1, 5),
    maxHp: clampInt(m?.maxHp, 1, 9999),
    ac: clampInt(m?.ac, 1, 40),
    atk: clampInt(m?.atk ?? 0, -5, 30),
    dmg: isValidDice(m?.dmg) ? String(m.dmg) : null,
    init: clampInt(m?.init ?? 0, -5, 20),
    xp: clampInt(m?.xp ?? 0, 0, 100000),
    hidden: Boolean(m?.hidden),
    color: /^#[0-9a-f]{6}$/i.test(m?.color) ? m.color : '#8e2b2b',
    size: clampInt(m?.size ?? 1, 1, MAX_TOKEN_SIZE),
    gmNotes: str(m?.gmNotes, 1000),
    ...sanitizeTokenVision(m),
    dx: clampInt(m?.dx ?? 0, 0, 59),
    dy: clampInt(m?.dy ?? 0, 0, 39)
  }
}

export function sanitizeEncounters (list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_ENCOUNTERS)
    .map(e => ({
      id: typeof e?.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : uid('e'),
      name: str(e?.name, 60) || 'การเผชิญหน้า',
      members: (Array.isArray(e?.members) ? e.members : []).slice(0, MAX_ENCOUNTER_TOKENS).map(sanitizeMember)
    }))
    .filter(e => e.members.length)
}

export const gmActions = {
  'settings:set' (pid, patch) {
    this.state.settings = sanitizeSettings({ ...this.state.settings, ...patch })
  },

  'gm:notes' (pid, { text }) {
    this.state.gmNotes = str(text, 5000)
  },

  /** Disconnect a player and refuse their rejoin until the room restarts. */
  'player:kick' (pid, { playerId }) {
    const p = this.state.players[playerId] ?? fail('ไม่พบผู้เล่น')
    if (p.id === pid || p.id === this.state.gmId) fail('เชิญ GM ออกจากห้องไม่ได้')
    this.kicked.add(p.id)
    p.connected = false
    this.system(`🚪 GM เชิญ ${p.name} ออกจากห้อง`)
    return { kickedId: p.id }
  },

  /** Save monsters/NPCs on the map (all, or the given ids) as a reusable encounter. */
  'encounter:save' (pid, { name, ids } = {}) {
    if (this.state.encounters.length >= MAX_ENCOUNTERS) fail(`บันทึกการเผชิญหน้าได้สูงสุด ${MAX_ENCOUNTERS} ชุด`)
    const pick = Array.isArray(ids) && ids.length
      ? ids.map(id => this.state.tokens[id]).filter(Boolean)
      : Object.values(this.state.tokens)
    const members = pick.filter(t => t.kind !== 'pc').slice(0, MAX_ENCOUNTER_TOKENS)
    if (!members.length) fail('ไม่มีมอนสเตอร์/NPC บนแผนที่ให้บันทึก')
    const minX = Math.min(...members.map(t => t.x))
    const minY = Math.min(...members.map(t => t.y))
    const enc = {
      id: uid('e'),
      name: str(name, 60) || `การเผชิญหน้า ${this.state.encounters.length + 1}`,
      members: members.map(t => sanitizeMember({ ...t, dx: t.x - minX, dy: t.y - minY }))
    }
    this.state.encounters.push(enc)
    return { id: enc.id }
  },

  'encounter:spawn' (pid, { id, x = 1, y = 1, hidden } = {}) {
    const enc = this.state.encounters.find(e => e.id === id) ?? fail('ไม่พบการเผชิญหน้า')
    this.ensureTokenRoom(enc.members.length)
    const ox = clampInt(x, 0, 59)
    const oy = clampInt(y, 0, 39)
    const created = enc.members.map(m => this.createToken({
      ...m, hp: m.maxHp, hidden: hidden === undefined ? m.hidden : Boolean(hidden), x: ox + m.dx, y: oy + m.dy
    }))
    const visible = created.filter(t => !this.concealed(t))
    if (visible.length) this.system(`⚔️ ${visible.map(t => t.name).join(', ')} ปรากฏตัว`)
    else this.system(`⚔️ วางการเผชิญหน้า "${enc.name}" (ซ่อนอยู่)`, { visibleTo: [this.state.gmId] })
    return { ids: created.map(t => t.id) }
  },

  'encounter:delete' (pid, { id }) {
    const i = this.state.encounters.findIndex(e => e.id === id)
    if (i < 0) fail('ไม่พบการเผชิญหน้า')
    this.state.encounters.splice(i, 1)
  }
}

for (const fn of Object.values(gmActions)) fn.gmOnly = true

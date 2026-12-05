// Authoritative game room state + action handlers.
// Pure logic (no networking) so it can be unit-tested and reused by any transport.
import { roll, naturalD20, isValidDice } from '../src/game/dice.js'
import {
  sanitizeCharacter, deriveCharacter, skillDamageDice, isHealingSkill,
  MONSTER_RANKS, MAP_THEMES, TIER_COST, levelFromXp, clampInt, fmtMod
} from '../src/game/rules.js'

const LOG_LIMIT = 300
const MAX_TOKENS = 80
const MAX_CHARACTERS = 40

let seq = 0
const uid = prefix => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

class GameError extends Error {}
const fail = msg => { throw new GameError(msg) }
const str = (v, max) => String(v ?? '').trim().slice(0, max)

export function createInitialState (name = 'โต๊ะแห่งรุ่งอรุณ') {
  return {
    name: str(name, 60) || 'โต๊ะแห่งรุ่งอรุณ',
    gmId: null,
    players: {},
    characters: {},
    tokens: {},
    map: { cols: 20, rows: 14, theme: 'dungeon' },
    scene: { title: 'บทนำ', text: '', islandId: null },
    combat: { active: false, round: 0, turn: 0, order: [] },
    pendingXp: 0,
    log: []
  }
}

export class Room {
  constructor ({ name, rng = Math.random, state } = {}) {
    this.rng = rng
    this.state = state ?? createInitialState(name)
  }

  // ---------- helpers ----------
  isGm (pid) { return pid != null && this.state.gmId === pid }

  playerName (pid) { return this.state.players[pid]?.name ?? 'ผู้เล่น' }

  pushLog (entry) {
    const e = { id: uid('l'), ts: Date.now(), ...entry }
    this.state.log.push(e)
    if (this.state.log.length > LOG_LIMIT) this.state.log.splice(0, this.state.log.length - LOG_LIMIT)
    return e
  }

  system (text, extra = {}) { return this.pushLog({ type: 'system', text, ...extra }) }

  getToken (id) { return this.state.tokens[id] ?? fail('ไม่พบโทเคน') }

  canControlToken (pid, token) {
    return this.isGm(pid) || (token.ownerId != null && token.ownerId === pid)
  }

  characterOf (token) { return token.characterId ? this.state.characters[token.characterId] : null }

  roll (expr, opts) { return roll(expr, { rng: this.rng, ...opts }) }

  // ---------- membership ----------
  join (pid, name, { wantGm = false } = {}) {
    if (!pid) fail('ไม่มีรหัสผู้เล่น')
    const existing = this.state.players[pid]
    const playerName = str(name, 30) || existing?.name || 'นักผจญภัย'
    this.state.players[pid] = { id: pid, name: playerName, connected: true, joinedAt: existing?.joinedAt ?? Date.now() }
    if (!this.state.gmId || (wantGm && !this.gmConnected())) {
      if (this.state.gmId !== pid) {
        this.state.gmId = pid
        this.system(`👑 ${playerName} เป็นผู้ดำเนินเกม (GM)`)
      }
    }
    this.system(existing ? `${playerName} กลับเข้าห้อง` : `${playerName} เข้าร่วมโต๊ะ`)
  }

  gmConnected () {
    const gm = this.state.players[this.state.gmId]
    return Boolean(gm?.connected)
  }

  disconnect (pid) {
    const p = this.state.players[pid]
    if (!p) return
    p.connected = false
    this.system(`${p.name} ออกจากห้อง`)
  }

  /** State as seen by one player: GM sees everything, others don't see hidden tokens or private logs. */
  viewFor (pid) {
    const s = this.state
    const gm = this.isGm(pid)
    const tokens = gm ? s.tokens : Object.fromEntries(Object.entries(s.tokens).filter(([, t]) => !t.hidden))
    const log = gm ? s.log : s.log.filter(e => !e.visibleTo || e.visibleTo.includes(pid))
    const order = gm ? s.combat.order : s.combat.order.filter(o => tokens[o.tokenId])
    const currentTokenId = s.combat.order[s.combat.turn]?.tokenId ?? null
    return {
      ...s,
      tokens,
      log,
      combat: { ...s.combat, order, currentTokenId: tokens[currentTokenId] ? currentTokenId : null },
      me: pid,
      isGm: gm
    }
  }

  // ---------- dispatcher ----------
  handle (pid, type, payload = {}) {
    if (!this.state.players[pid]) fail('ยังไม่ได้เข้าร่วมห้อง')
    const fn = ACTIONS[type]
    if (!fn) fail(`ไม่รู้จักคำสั่ง ${type}`)
    if (fn.gmOnly && !this.isGm(pid)) fail('คำสั่งนี้สำหรับ GM เท่านั้น')
    return fn.call(this, pid, payload ?? {}) ?? null
  }

  // ---------- combat math ----------
  attackProfile (attacker, skill) {
    const ch = this.characterOf(attacker)
    if (ch) {
      const d = deriveCharacter(ch)
      if (skill) return { bonus: d.skillAttack, dmg: skillDamageDice(skill, d.primaryMod), label: skill.name }
      return { bonus: d.weaponAttack, dmg: d.weaponDamage, label: 'โจมตีด้วยอาวุธ' }
    }
    return { bonus: attacker.atk ?? 0, dmg: attacker.dmg || '1d6', label: 'โจมตี' }
  }

  applyHp (token, newHp) {
    token.hp = clampInt(newHp, 0, token.maxHp)
    const ch = this.characterOf(token)
    if (ch) ch.hp = token.hp
    if (token.hp === 0 && !token.down) {
      token.down = true
      if (token.kind === 'monster' && token.xp) this.state.pendingXp += token.xp
      this.system(`💀 ${token.name} ล้มลง!`)
    } else if (token.hp > 0) {
      token.down = false
    }
  }

  createToken (t) {
    if (Object.keys(this.state.tokens).length >= MAX_TOKENS) fail('โทเคนบนแผนที่เต็มแล้ว')
    const { cols, rows } = this.state.map
    // keep the id when loading a save (combat order refers to it), otherwise generate one
    const keepId = typeof t.id === 'string' && /^[\w-]{1,40}$/.test(t.id) && !this.state.tokens[t.id]
    const token = {
      id: keepId ? t.id : uid('t'),
      kind: t.kind,
      name: t.name,
      characterId: t.characterId ?? null,
      ownerId: t.ownerId ?? null,
      refId: t.refId ?? null,
      hp: t.hp ?? t.maxHp,
      maxHp: t.maxHp,
      ac: t.ac,
      atk: t.atk ?? 0,
      dmg: t.dmg ?? null,
      init: t.init ?? 0,
      xp: t.xp ?? 0,
      rank: t.rank ?? null,
      hidden: Boolean(t.hidden),
      color: t.color ?? '#888888',
      conditions: Array.isArray(t.conditions) ? t.conditions.slice(0, 8).map(c => str(c, 20)).filter(Boolean) : [],
      down: false,
      x: clampInt(t.x ?? Math.floor(cols / 2), 0, cols - 1),
      y: clampInt(t.y ?? Math.floor(rows / 2), 0, rows - 1)
    }
    this.state.tokens[token.id] = token
    return token
  }

  /** Full state for the host autosave (everything needed to resume exactly where we were). */
  snapshot () {
    return { version: 1, kind: 'autosave', savedAt: new Date().toISOString(), state: this.state }
  }

  /**
   * Load a campaign export (characters/map/tokens/scene) or, with full=true, an autosave
   * (also players, GM, combat order and log). Everything is sanitized.
   */
  loadSnapshot (data, { full = false } = {}) {
    if (!data || typeof data !== 'object') fail('ไฟล์เซฟไม่ถูกต้อง')
    const chars = {}
    for (const c of Object.values(data.characters ?? {}).slice(0, MAX_CHARACTERS)) {
      const s = sanitizeCharacter(c)
      if (s.id) chars[s.id] = s
    }
    this.state.characters = chars
    this.state.tokens = {}
    this.state.map = { cols: 20, rows: 14, theme: 'dungeon' }
    ACTIONS['map:set'].call(this, null, data.map ?? {})
    for (const t of Object.values(data.tokens ?? {}).slice(0, MAX_TOKENS)) {
      const maxHp = clampInt(t.maxHp, 1, 9999)
      const created = this.createToken({
        ...t,
        name: str(t.name, 40) || 'โทเคน',
        maxHp,
        hp: clampInt(t.hp, 0, maxHp),
        ac: clampInt(t.ac, 1, 40),
        atk: clampInt(t.atk ?? 0, -5, 30),
        init: clampInt(t.init ?? 0, -5, 20),
        xp: clampInt(t.xp ?? 0, 0, 100000),
        dmg: isValidDice(t.dmg) ? t.dmg : null,
        color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#888888',
        characterId: chars[t.characterId] ? t.characterId : null,
        ownerId: t.ownerId ? str(t.ownerId, 64) : null,
        kind: ['pc', 'npc', 'monster'].includes(t.kind) ? t.kind : 'monster'
      })
      created.down = created.hp === 0
    }
    this.state.scene = { title: str(data.scene?.title, 80), text: str(data.scene?.text, 3000), islandId: str(data.scene?.islandId, 10) || null }
    this.state.pendingXp = clampInt(data.pendingXp ?? 0, 0, 1_000_000)
    this.state.name = str(data.name, 60) || this.state.name
    this.state.combat = { active: false, round: 0, turn: 0, order: [] }
    if (!full) return

    const players = {}
    for (const p of Object.values(data.players ?? {}).slice(0, 50)) {
      if (typeof p?.id !== 'string' || p.id.length < 8 || p.id.length > 64) continue
      players[p.id] = { id: p.id, name: str(p.name, 30) || 'นักผจญภัย', connected: false, joinedAt: Number(p.joinedAt) || Date.now() }
    }
    this.state.players = players
    this.state.gmId = players[data.gmId] ? data.gmId : null
    const order = (data.combat?.order ?? [])
      .filter(o => this.state.tokens[o?.tokenId])
      .map(o => ({ tokenId: o.tokenId, init: clampInt(o.init, -50, 100) }))
    if (data.combat?.active && order.length) {
      this.state.combat = {
        active: true,
        round: clampInt(data.combat.round, 1, 100000),
        turn: clampInt(data.combat.turn, 0, order.length - 1),
        order
      }
    }
    this.state.log = (Array.isArray(data.log) ? data.log : [])
      .filter(e => e && typeof e === 'object' && typeof e.type === 'string')
      .slice(-LOG_LIMIT)
      .map(e => ({
        ...e,
        text: str(e.text, 3000),
        detail: e.detail === undefined ? undefined : str(e.detail, 1000),
        visibleTo: Array.isArray(e.visibleTo) ? e.visibleTo.map(String) : undefined
      }))
  }

  announceTurn () {
    const c = this.state.combat
    const entry = c.order[c.turn]
    const t = entry && this.state.tokens[entry.tokenId]
    if (!t) return
    const opts = t.hidden ? { visibleTo: [this.state.gmId] } : {}
    this.system(t.down ? `(${t.name} หมดสติ ข้ามตา)` : `▶️ ตาของ ${t.name}`, opts)
  }

  pruneCombat () {
    const c = this.state.combat
    if (!c.active) return
    const currentId = c.order[c.turn]?.tokenId
    c.order = c.order.filter(o => this.state.tokens[o.tokenId])
    const idx = c.order.findIndex(o => o.tokenId === currentId)
    c.turn = idx >= 0 ? idx : Math.min(c.turn, Math.max(0, c.order.length - 1))
    if (!c.order.length) ACTIONS['combat:end'].call(this)
  }

  spendSkill (ch, skill) {
    const cost = TIER_COST[skill.tier] ?? 1
    if (skill.kind === 'ultimate' && ch.ultimateUsed) fail('ใช้ท่าไม้ตายไปแล้ว ต้องพักยาวก่อน')
    if (ch.ep < cost) fail(`พลังงานไม่พอ (ต้องใช้ ${cost} EP)`)
    ch.ep -= cost
    if (skill.kind === 'ultimate') ch.ultimateUsed = true
    return cost
  }
}

// Each action: function(pid, payload) bound to the Room. Set .gmOnly = true to restrict.
const ACTIONS = {
  chat (pid, { text }) {
    const t = str(text, 500)
    if (!t) return
    const m = /^\/(r|roll)\s+(.+)$/i.exec(t)
    if (m) return ACTIONS.roll.call(this, pid, { expr: m[2] })
    const gm = /^\/(gm|w)\s+(.+)$/i.exec(t)
    if (gm) {
      return this.pushLog({ type: 'chat', from: this.playerName(pid), fromId: pid, text: `(กระซิบ GM) ${gm[2]}`, visibleTo: [pid, this.state.gmId] })
    }
    this.pushLog({ type: 'chat', from: this.playerName(pid), fromId: pid, text: t })
  },

  roll (pid, { expr, label, secret }) {
    if (!isValidDice(expr)) fail('สูตรทอยเต๋าไม่ถูกต้อง เช่น 1d20+3, 2d6, 4d6kh3')
    const r = this.roll(expr)
    const visibleTo = secret ? [...new Set([pid, this.state.gmId])] : undefined
    return this.pushLog({
      type: 'roll', from: this.playerName(pid), fromId: pid, label: str(label, 60),
      expr: r.expr, total: r.total, detail: r.text, nat: naturalD20(r), secret: Boolean(secret), visibleTo
    })
  },

  'character:save' (pid, { character }) {
    const incoming = sanitizeCharacter(character)
    const existing = incoming.id ? this.state.characters[incoming.id] : null
    if (existing) {
      if (!this.isGm(pid) && existing.ownerId !== pid) fail('แก้ไขได้เฉพาะตัวละครของตัวเอง')
      incoming.ownerId = this.isGm(pid) ? (incoming.ownerId ?? existing.ownerId) : existing.ownerId
      // players can't grant themselves xp/levels; only GM changes those after creation
      if (!this.isGm(pid)) {
        incoming.level = existing.level
        incoming.xp = existing.xp
      }
    } else {
      if (Object.keys(this.state.characters).length >= MAX_CHARACTERS) fail('ตัวละครเต็มแล้ว')
      incoming.id = uid('c')
      incoming.ownerId = this.isGm(pid) ? (incoming.ownerId ?? pid) : pid
      if (!this.isGm(pid)) { incoming.level = 1; incoming.xp = 0 }
      this.system(`✨ ${this.playerName(pid)} สร้างตัวละคร ${incoming.name}`)
    }
    const fixed = sanitizeCharacter(incoming)
    this.state.characters[fixed.id] = fixed
    // keep linked tokens in sync
    const d = deriveCharacter(fixed)
    for (const t of Object.values(this.state.tokens)) {
      if (t.characterId === fixed.id) Object.assign(t, { name: fixed.name, maxHp: d.maxHp, hp: fixed.hp, ac: d.ac, color: fixed.color, ownerId: fixed.ownerId })
    }
    return { id: fixed.id }
  },

  'character:delete' (pid, { id }) {
    const ch = this.state.characters[id] ?? fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && ch.ownerId !== pid) fail('ลบได้เฉพาะตัวละครของตัวเอง')
    delete this.state.characters[id]
    for (const [tid, t] of Object.entries(this.state.tokens)) if (t.characterId === id) delete this.state.tokens[tid]
    this.pruneCombat()
  },

  'token:spawnPc' (pid, { characterId, x, y }) {
    const ch = this.state.characters[characterId] ?? fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && ch.ownerId !== pid) fail('วางได้เฉพาะตัวละครของตัวเอง')
    if (Object.values(this.state.tokens).some(t => t.characterId === characterId)) fail('ตัวละครนี้อยู่บนแผนที่แล้ว')
    const d = deriveCharacter(ch)
    return this.createToken({
      kind: 'pc', name: ch.name, characterId, ownerId: ch.ownerId, hp: ch.hp, maxHp: d.maxHp, ac: d.ac,
      init: d.initiative, color: ch.color, x, y
    })
  },

  'token:spawn' (pid, p) {
    const rank = MONSTER_RANKS[clampInt(p.rank, 1, 5)]
    const count = clampInt(p.count ?? 1, 1, 10)
    const ids = []
    for (let i = 0; i < count; i++) {
      const name = str(p.name, 40) || 'ศัตรู'
      ids.push(this.createToken({
        kind: p.kind === 'npc' ? 'npc' : 'monster',
        name: count > 1 ? `${name} ${i + 1}` : name,
        refId: str(p.refId, 20) || null,
        maxHp: clampInt(p.hp ?? rank.hp, 1, 9999),
        ac: clampInt(p.ac ?? rank.ac, 1, 40),
        atk: clampInt(p.atk ?? rank.atk, -5, 30),
        dmg: isValidDice(p.dmg) ? String(p.dmg).replace(/\s+/g, '') : rank.dmg,
        init: clampInt(p.init ?? rank.init, -5, 20),
        xp: p.kind === 'npc' ? 0 : clampInt(p.xp ?? rank.xp, 0, 100000),
        rank: clampInt(p.rank, 1, 5),
        hidden: Boolean(p.hidden),
        color: p.kind === 'npc' ? '#3a6b7c' : '#8e2b2b',
        x: (p.x ?? 0) + i,
        y: p.y
      }).id)
    }
    this.system(`${p.kind === 'npc' ? '🧑' : '👹'} ${str(p.name, 40)}${count > 1 ? ` ×${count}` : ''} ปรากฏตัว`, p.hidden ? { visibleTo: [this.state.gmId] } : {})
    return { ids }
  },

  'token:move' (pid, { id, x, y }) {
    const t = this.getToken(id)
    if (!this.canControlToken(pid, t)) fail('ขยับได้เฉพาะโทเคนของตัวเอง')
    t.x = clampInt(x, 0, this.state.map.cols - 1)
    t.y = clampInt(y, 0, this.state.map.rows - 1)
  },

  'token:update' (pid, { id, patch = {} }) {
    const t = this.getToken(id)
    const gm = this.isGm(pid)
    if (!this.canControlToken(pid, t)) fail('แก้ไขได้เฉพาะโทเคนของตัวเอง')
    if (patch.conditions !== undefined) t.conditions = (Array.isArray(patch.conditions) ? patch.conditions : []).slice(0, 8).map(c => str(c, 20)).filter(Boolean)
    if (patch.hp !== undefined) this.applyHp(t, patch.hp)
    if (!gm) return
    if (patch.name !== undefined) t.name = str(patch.name, 40) || t.name
    if (patch.maxHp !== undefined) { t.maxHp = clampInt(patch.maxHp, 1, 9999); t.hp = Math.min(t.hp, t.maxHp) }
    if (patch.ac !== undefined) t.ac = clampInt(patch.ac, 1, 40)
    if (patch.atk !== undefined) t.atk = clampInt(patch.atk, -5, 30)
    if (patch.dmg !== undefined && isValidDice(patch.dmg)) t.dmg = String(patch.dmg)
    if (patch.hidden !== undefined) t.hidden = Boolean(patch.hidden)
  },

  'token:remove' (pid, { id }) {
    const t = this.getToken(id)
    if (!this.isGm(pid) && !(t.kind === 'pc' && t.ownerId === pid)) fail('ลบได้เฉพาะโทเคนของตัวเอง')
    delete this.state.tokens[id]
    this.pruneCombat()
  },

  'hp:adjust' (pid, { id, delta }) {
    const t = this.getToken(id)
    if (!this.canControlToken(pid, t)) fail('ปรับได้เฉพาะโทเคนของตัวเอง')
    const d = clampInt(delta, -9999, 9999)
    this.applyHp(t, t.hp + d)
    this.system(`${t.name} ${d >= 0 ? 'ฟื้น' : 'เสีย'} ${Math.abs(d)} HP (${t.hp}/${t.maxHp})`)
  },

  /** Weapon attack or skill use. Resolves the roll on the server. */
  attack (pid, { attackerId, targetId, skillId }) {
    const attacker = this.getToken(attackerId)
    if (!this.canControlToken(pid, attacker)) fail('สั่งได้เฉพาะโทเคนของตัวเอง')
    if (attacker.down) fail(`${attacker.name} หมดสติอยู่`)
    const ch = this.characterOf(attacker)
    let skill = null
    if (skillId) {
      if (!ch) fail('โทเคนนี้ไม่มีสกิล')
      skill = ch.skills.find(s => s.id === skillId) ?? fail('ตัวละครไม่มีสกิลนี้')
    }
    const target = targetId ? this.getToken(targetId) : null

    // non-damaging skills: spend EP and narrate (GM adjudicates), healing skills restore HP
    if (skill && (skill.kind === 'support' || skill.kind === 'passive')) {
      if (skill.kind === 'passive') fail('สกิลติดตัวทำงานอัตโนมัติ ไม่ต้องกดใช้')
      const cost = this.spendSkill(ch, skill)
      if (isHealingSkill(skill)) {
        const who = target ?? attacker
        const d = deriveCharacter(ch)
        const r = this.roll(skillDamageDice(skill, d.primaryMod))
        this.applyHp(who, who.hp + Math.max(1, r.total))
        return this.pushLog({ type: 'action', from: attacker.name, text: `💚 ${attacker.name} ใช้ ${skill.name} รักษา ${who.name} +${Math.max(1, r.total)} HP`, detail: `${r.text} · -${cost} EP` })
      }
      return this.pushLog({ type: 'action', from: attacker.name, text: `✨ ${attacker.name} ใช้ ${skill.name}${target ? ` กับ ${target.name}` : ''}`, detail: `${skill.effect} · -${cost} EP (GM ตัดสินผล)` })
    }

    if (!target) fail('เลือกเป้าหมายก่อน')
    if (target.id === attacker.id) fail('โจมตีตัวเองไม่ได้')
    const cost = skill ? this.spendSkill(ch, skill) : 0
    const prof = this.attackProfile(attacker, skill)
    const atk = this.roll(`1d20${prof.bonus ? fmtMod(prof.bonus) : ''}`)
    const nat = naturalD20(atk)
    const crit = nat === 20
    const hit = nat !== 1 && (crit || atk.total >= target.ac)
    let dmgText = ''
    let dmg = 0
    if (hit) {
      const r = this.roll(prof.dmg, { crit })
      dmg = Math.max(1, r.total)
      this.applyHp(target, target.hp - dmg)
      dmgText = `${r.text} = ${dmg}`
    }
    const verdict = crit ? '💥 คริติคอล!' : hit ? '🎯 โดน' : nat === 1 ? '❌ พลาดอย่างแรง' : '🛡️ พลาด'
    return this.pushLog({
      type: 'action',
      from: attacker.name,
      text: `⚔️ ${attacker.name} → ${target.name} (${prof.label}) ${verdict}${hit ? ` ${dmg} ดาเมจ` : ''}`,
      detail: `ทอย ${atk.text} = ${atk.total} vs AC ${target.ac}${dmgText ? ` · ดาเมจ ${dmgText}` : ''}${cost ? ` · -${cost} EP` : ''}`
    })
  },

  'combat:start' () {
    const tokens = Object.values(this.state.tokens).filter(t => !t.down)
    if (!tokens.length) fail('ไม่มีโทเคนบนแผนที่')
    const order = tokens.map(t => {
      const r = this.roll(`1d20${t.init ? fmtMod(t.init) : ''}`)
      return { tokenId: t.id, init: r.total, tie: this.rng() }
    }).sort((a, b) => b.init - a.init || b.tie - a.tie).map(({ tokenId, init }) => ({ tokenId, init }))
    this.state.combat = { active: true, round: 1, turn: 0, order }
    const visibleOrder = order.filter(o => !this.state.tokens[o.tokenId].hidden)
    this.system(`⚔️ เริ่มการต่อสู้! ลำดับ: ${visibleOrder.map(o => `${this.state.tokens[o.tokenId].name}(${o.init})`).join(', ')}`)
    this.announceTurn()
  },

  'combat:next' (pid) {
    const c = this.state.combat
    if (!c.active) fail('ยังไม่ได้เริ่มการต่อสู้')
    const current = this.state.tokens[c.order[c.turn]?.tokenId]
    if (!this.isGm(pid) && !(current && current.ownerId === pid)) fail('ยังไม่ถึงตาของคุณ')
    if (!c.order.length) return
    c.turn += 1
    if (c.turn >= c.order.length) { c.turn = 0; c.round += 1; this.system(`— รอบที่ ${c.round} —`) }
    this.announceTurn()
  },

  'combat:end' () {
    this.state.combat = { active: false, round: 0, turn: 0, order: [] }
    this.system('🏳️ จบการต่อสู้')
  },

  'scene:set' (pid, { title, text, islandId, theme }) {
    this.state.scene = { title: str(title, 80), text: str(text, 3000), islandId: str(islandId, 10) || null }
    if (theme && MAP_THEMES[theme]) this.state.map.theme = theme
    this.pushLog({ type: 'narration', from: 'GM', text: `📜 ${this.state.scene.title}${this.state.scene.text ? '\n' + this.state.scene.text : ''}` })
  },

  narrate (pid, { text }) {
    const t = str(text, 2000)
    if (t) this.pushLog({ type: 'narration', from: 'GM', text: t })
  },

  'map:set' (pid, { cols, rows, theme }) {
    const m = this.state.map
    if (cols !== undefined) m.cols = clampInt(cols, 6, 60)
    if (rows !== undefined) m.rows = clampInt(rows, 6, 40)
    if (theme && MAP_THEMES[theme]) m.theme = theme
    for (const t of Object.values(this.state.tokens)) {
      t.x = Math.min(t.x, m.cols - 1)
      t.y = Math.min(t.y, m.rows - 1)
    }
  },

  rest (pid, { type }) {
    const long = type === 'long'
    for (const ch of Object.values(this.state.characters)) {
      const d = deriveCharacter(ch)
      ch.ep = d.maxEp
      if (long) { ch.hp = d.maxHp; ch.ultimateUsed = false }
    }
    for (const t of Object.values(this.state.tokens)) {
      const ch = this.characterOf(t)
      if (ch) { t.hp = ch.hp; t.down = t.hp === 0 }
    }
    this.system(long ? '🏕️ พักยาว: ฟื้นฟู HP, EP และท่าไม้ตายทั้งหมด' : '☕ พักสั้น: ฟื้นฟู EP ทั้งหมด')
  },

  'xp:award' (pid, { amount, characterIds }) {
    const pool = amount === undefined ? this.state.pendingXp : clampInt(amount, 0, 1_000_000)
    const targets = (Array.isArray(characterIds) && characterIds.length
      ? characterIds.map(id => this.state.characters[id]).filter(Boolean)
      : Object.values(this.state.characters))
    if (!targets.length) fail('ไม่มีตัวละครที่จะรับ XP')
    if (pool <= 0) fail('ไม่มี XP ให้แจก')
    const each = Math.floor(pool / targets.length)
    for (const ch of targets) {
      ch.xp += each
      const newLevel = levelFromXp(ch.xp)
      if (newLevel > ch.level) {
        ch.level = newLevel
        const d = deriveCharacter(ch)
        ch.hp = d.maxHp
        ch.ep = d.maxEp
        for (const t of Object.values(this.state.tokens)) if (t.characterId === ch.id) Object.assign(t, { maxHp: d.maxHp, hp: d.maxHp, ac: d.ac })
        this.system(`🆙 ${ch.name} เลื่อนเป็นเลเวล ${newLevel}!`)
      }
    }
    if (amount === undefined) this.state.pendingXp = 0
    this.system(`⭐ แจก ${each} XP ให้ ${targets.map(c => c.name).join(', ')}`)
  },

  'gm:transfer' (pid, { playerId }) {
    const p = this.state.players[playerId] ?? fail('ไม่พบผู้เล่น')
    this.state.gmId = p.id
    this.system(`👑 ${p.name} เป็น GM คนใหม่`)
  },

  'room:rename' (pid, { name }) {
    this.state.name = str(name, 60) || this.state.name
  },

  'room:export' () {
    const { name, characters, tokens, map, scene, pendingXp, log } = this.state
    return { version: 1, exportedAt: new Date().toISOString(), name, characters, tokens, map, scene, pendingXp, log: log.slice(-100) }
  },

  'room:import' (pid, { data }) {
    if (!data || data.version !== 1) fail('ไฟล์เซฟไม่ถูกต้อง')
    this.loadSnapshot(data)
    this.system('📂 โหลดแคมเปญจากไฟล์เซฟแล้ว')
  }
}

for (const k of ['combat:start', 'combat:end', 'scene:set', 'narrate', 'map:set', 'rest', 'xp:award',
  'gm:transfer', 'room:rename', 'room:export', 'room:import', 'token:spawn']) ACTIONS[k].gmOnly = true

export { GameError, ACTIONS }

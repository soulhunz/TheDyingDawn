// Token actions: spawn, move, edit, duplicate, reveal, remove and HP.
// Each action is function(pid, payload) bound to the Room. Set .gmOnly = true to restrict.
import { isValidDice } from '../../src/game/dice.js'
import { deriveCharacter, MONSTER_RANKS, MAX_TOKEN_SIZE, clampInt } from '../../src/game/rules.js'
import { moveBlocked, sanitizeTokenVision } from '../../src/game/vision.js'
import { canPlaceToken, walkBudget, walkRules, walkStepCost } from '../../src/game/tactics.js'
import { fail, str } from '../util.js'

function nextCopyName (name, tokens) {
  const base = name.replace(/\s+\d+$/, '').slice(0, 34)
  const used = new Set(Object.values(tokens).map(t => t.name))
  for (let n = 2; n < 1000; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`
  return base
}

export const tokenActions = {
  'token:spawnPc' (pid, { characterId, x, y, placeOnMap }) {
    const ch = this.state.characters[characterId] ?? fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && ch.ownerId !== pid) fail('วางได้เฉพาะตัวละครของตัวเอง')
    if (Object.values(this.state.tokens).some(t => t.characterId === characterId)) fail('ตัวละครนี้อยู่บนแผนที่แล้ว')
    if (placeOnMap && !canPlaceToken(this.state.map, Object.values(this.state.tokens), { x, y })) fail('ช่องนี้วางตัวละครไม่ได้')
    const d = deriveCharacter(ch)
    return this.createToken({
      kind: 'pc', name: ch.name, characterId, ownerId: ch.ownerId, hp: ch.hp, maxHp: d.maxHp, ac: d.ac,
      init: d.initiative, color: ch.color, x, y
    })
  },

  'token:spawn' (pid, p) {
    const rank = MONSTER_RANKS[clampInt(p.rank, 1, 5)]
    const count = clampInt(p.count ?? 1, 1, 10)
    const size = clampInt(p.size ?? 1, 1, MAX_TOKEN_SIZE)
    this.ensureTokenRoom(count)
    const created = []
    for (let i = 0; i < count; i++) {
      const name = str(p.name, 40) || 'ศัตรู'
      created.push(this.createToken({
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
        size,
        x: (p.x ?? 0) + i * size,
        y: p.y
      }))
    }
    this.system(`${p.kind === 'npc' ? '🧑' : '👹'} ${str(p.name, 40)}${count > 1 ? ` ×${count}` : ''} ปรากฏตัว`, this.secrecy(created))
    return { ids: created.map(t => t.id) }
  },

  'token:move' (pid, { id, x, y }) {
    const t = this.getToken(id)
    if (!this.canControlToken(pid, t)) fail('ขยับได้เฉพาะโทเคนของตัวเอง')
    const gm = this.isGm(pid)
    if (!gm && t.locked) fail('โทเคนนี้ถูก GM ล็อกไว้')
    const nx = clampInt(x, 0, this.state.map.cols - t.size)
    const ny = clampInt(y, 0, this.state.map.rows - t.size)
    let moveCost
    if (Object.values(this.state.map.terrain).some(kind => kind === 'blocked' || kind === 'difficult')) {
      const canStep = walkRules({ map: this.state.map, walls: this.state.walls, tokens: [], token: t })
      let current = t
      moveCost = 0
      while (current.x !== nx || current.y !== ny) {
        const next = { x: current.x + Math.sign(nx - current.x), y: current.y + Math.sign(ny - current.y) }
        if (!canStep(current, next)) fail('เส้นทางนี้เดินผ่านไม่ได้ ให้เลือกเส้นทางใหม่')
        moveCost += walkStepCost(this.state.map, t, next)
        current = next
      }
    }
    if (!gm && moveBlocked(t, { x: nx, y: ny }, this.state.walls)) fail('มีกำแพงหรือประตูปิดขวางอยู่ (เดินอ้อมทีละช่วง)')
    if (!gm) this.checkCombatMove(t, nx, ny, moveCost)
    t.x = nx
    t.y = ny
  },

  'token:walk' (pid, { id, from, path }) {
    if (!this.state.combat.active) fail('รอ GM เริ่มเล่นก่อน')
    const token = this.getToken(id)
    if (!this.canControlToken(pid, token)) fail('ขยับได้เฉพาะโทเคนของตัวเอง')
    if (token.locked && !this.isGm(pid)) fail('โทเคนนี้ถูก GM ล็อกไว้')
    if (token.down) fail('ตัวละครหมดสติอยู่')
    if (from?.x !== token.x || from?.y !== token.y) fail('โทเคนเปลี่ยนตำแหน่งแล้ว เลือกทางเดินใหม่')
    const { map, walls, tokens, combat } = this.state
    const currentTokenId = combat.order[combat.turn]?.tokenId
    const budget = walkBudget(token, { ...combat, currentTokenId }, this.speedOf(token))
    if (combat.active && currentTokenId !== token.id) fail('ระหว่างต่อสู้ เดินได้เฉพาะในเทิร์นของตัวเอง')
    if (combat.moveUsed > 0) fail('เดินไปแล้วในเทิร์นนี้')
    if (!Array.isArray(path) || !path.length || path.length > budget) fail(`เดินได้อีก ${budget} ช่อง`)
    const canStep = walkRules({ map, walls, tokens: Object.values(tokens), token })
    let current = token
    let cost = 0
    for (const step of path) {
      if (!canStep(current, step)) fail('เส้นทางนี้เดินผ่านไม่ได้')
      cost += walkStepCost(map, token, step)
      if (cost > budget) fail(`เดินได้อีก ${budget} ช่อง เส้นทางนี้ใช้ระยะมากเกินไป`)
      current = step
    }
    token.x = current.x
    token.y = current.y
    if (combat.active) combat.moveUsed += cost
    return { id, x: token.x, y: token.y }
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
    if (patch.init !== undefined) t.init = clampInt(patch.init, -5, 20)
    if (patch.hidden !== undefined) t.hidden = Boolean(patch.hidden)
    if (patch.locked !== undefined) t.locked = Boolean(patch.locked)
    if (patch.gmNotes !== undefined) t.gmNotes = str(patch.gmNotes, 1000)
    const vision = sanitizeTokenVision({ ...t, ...patch })
    for (const k of ['sight', 'darkvision', 'light']) if (patch[k] !== undefined) t[k] = vision[k]
    if (patch.size !== undefined) {
      t.size = clampInt(patch.size, 1, MAX_TOKEN_SIZE)
      this.clampTokenPosition(t)
    }
  },

  'token:duplicate' (pid, { id }) {
    const t = this.getToken(id)
    if (t.kind === 'pc') fail('คัดลอกโทเคนของผู้เล่นไม่ได้')
    const { id: _id, down: _down, ...rest } = t
    const copy = this.createToken({ ...rest, name: nextCopyName(t.name, this.state.tokens), conditions: [...t.conditions], x: t.x + t.size })
    copy.down = copy.hp === 0
    return { id: copy.id }
  },

  /** Make hidden tokens visible (the given ids, or every hidden token). */
  'token:reveal' (pid, { ids } = {}) {
    const list = Array.isArray(ids) && ids.length
      ? ids.map(id => this.state.tokens[id]).filter(Boolean)
      : Object.values(this.state.tokens)
    const shown = list.filter(t => t.hidden)
    if (!shown.length) fail('ไม่มีโทเคนที่ซ่อนอยู่')
    for (const t of shown) t.hidden = false
    // tokens still under fog stay unknown to players
    const visible = shown.filter(t => !this.concealed(t))
    if (visible.length) this.system(`👁️ ${visible.map(t => t.name).join(', ')} ปรากฏตัว`)
    return { count: shown.length }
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
    this.system(`${t.name} ${d >= 0 ? 'ฟื้น' : 'เสีย'} ${Math.abs(d)} HP (${t.hp}/${t.maxHp})`, this.secrecy([t], pid))
  }
}

for (const k of ['token:spawn', 'token:duplicate', 'token:reveal']) tokenActions[k].gmOnly = true

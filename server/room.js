// Authoritative game room state + action handlers.
// Pure logic (no networking) so it can be unit-tested and reused by any transport.
import { roll, naturalD20, isValidDice, diceFaces } from '../src/game/dice.js'
import {
  sanitizeCharacter, deriveCharacter, skillDamageDice, isHealingSkill, playerCharacterError, validCharacterPortrait, sanitizeCharacterForms,
  MAP_THEMES, TIER_COST, MAX_TOKEN_SIZE, ABILITIES, levelFromXp, clampInt, fmtMod, mod
} from '../src/game/rules.js'
import { decodeFog, encodeFog, fillFog, getCell, resizeFog, isAreaRevealed } from '../src/game/fog.js'
import { TERRAIN, TERRAIN_PRESETS, CUSTOM_ARTWORK, customArtworkSize, mapArtworkSize, mapGridLimits, terrainArtwork, terrainWithin } from '../src/game/terrain.js'
import { buildMapImage, sanitizeMapImage } from './mapImage.js'
import { computeVision, distanceToWall, wallsSeen, sanitizeTokenVision } from '../src/game/vision.js'
import { GameError, fail, str, uid } from './util.js'
import { migrate, SAVE_VERSION } from './migrations.js'
import { tokenActions } from './actions/tokens.js'
import { gmActions, sanitizeSettings, sanitizeEncounters } from './actions/gm.js'
import { fogActions } from './actions/fog.js'
import { wallActions, sanitizeWalls } from './actions/walls.js'
import { combatAbilities, combatSkills } from '../src/game/characterForms.js'
import { attackCells, attackCoverBonus, canTargetAttack, cellKey, skillArea, skillRadius } from '../src/game/tactics.js'

const LOG_LIMIT = 300
const MAX_TOKENS = 80
const MAX_CHARACTERS = 40

// fields a player can't change on an existing character (only the GM can)
const PLAYER_LOCKED_FIELDS = ['level', 'xp', 'hp', 'ep', 'ultimateUsed', 'abilities', 'armor', 'raceId', 'source']

const emptyCombat = () => ({ active: false, round: 0, turn: 0, order: [], moveUsed: 0, actionUsed: false })

function sceneObjective (data) {
  const title = str(data?.title, 120)
  if (!title) return null
  const total = clampInt(data.total, 1, 999)
  return { title, total, progress: clampInt(data.progress ?? 0, 0, total) }
}

function onMap (point, map) {
  return Number.isInteger(point?.x) && Number.isInteger(point.y) &&
    point.x >= 0 && point.y >= 0 && point.x < map.cols && point.y < map.rows
}

function setCharacterPortraits (character, portrait, fullPortrait) {
  if (portrait !== null && !validCharacterPortrait(portrait)) fail('รูปโปรไฟล์ไม่ถูกต้องหรือมีขนาดใหญ่เกินไป')
  if (fullPortrait != null && !validCharacterPortrait(fullPortrait, true)) fail('รูปตัวละครไม่ถูกต้องหรือมีขนาดใหญ่เกินไป')
  if (portrait === null) {
    delete character.portrait
    delete character.fullPortrait
    return
  }
  if (fullPortrait) character.fullPortrait = fullPortrait
  else if (fullPortrait === null || character.portrait !== portrait) delete character.fullPortrait
  character.portrait = portrait
}

export function createInitialState (name = 'โต๊ะแห่งรุ่งอรุณ') {
  return {
    name: str(name, 60) || 'โต๊ะแห่งรุ่งอรุณ',
    gmId: null,
    players: {},
    characters: {},
    tokens: {},
    map: { cols: 20, rows: 14, theme: 'dungeon', terrain: {}, artwork: null, ready: false },
    // uploaded map image bytes ({ id, mime, data }); never broadcast, fetched by id
    mapImage: null,
    fog: { enabled: false, revealed: fillFog(20, 14, false) },
    walls: [],
    settings: sanitizeSettings({}),
    scene: { title: 'บทนำ', text: '', islandId: null, objective: null, points: [] },
    combat: emptyCombat(),
    pendingXp: 0,
    gmNotes: '',
    encounters: [],
    log: []
  }
}

/** Token as a player sees it: no GM notes, and no attack stats/rewards for creatures they don't own. */
function redactToken (t, pid) {
  const { gmNotes, ...rest } = t
  if (t.kind === 'pc' || t.ownerId === pid) return rest
  const { atk, dmg, xp, refId, ...pub } = rest
  return pub
}

export class Room {
  constructor ({ name, rng = Math.random, state, mapPreset } = {}) {
    this.rng = rng
    this.state = state ?? createInitialState(name)
    // players kicked by the GM (until the room restarts)
    this.kicked = new Set()
    // bumped on every wall change; part of the vision cache key
    this.wallsRev = 0
    this.visionCache = new Map()
    if (!state && mapPreset) ACTIONS['terrain:preset'].call(this, null, { preset: mapPreset })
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

  fogBits () {
    const { cols, rows } = this.state.map
    return decodeFog(this.state.fog.revealed, cols, rows)
  }

  nearbyVision (pid = null) {
    const { map, tokens, walls } = this.state
    const viewers = Object.values(tokens).filter(token => token.kind === 'pc' && (pid == null || token.ownerId === pid))
      .map(token => ({ ...token, sight: 2 }))
    return computeVision({ cols: map.cols, rows: map.rows, walls, viewers })
  }

  visibleFog (pid = null, nearby = this.nearbyVision(pid)) {
    return this.fogBits().map((byte, i) => byte | nearby[i])
  }

  /**
   * Hidden by the GM, an NPC/monster in unrevealed fog, or (dynamic lighting) out of the party's sight:
   * players must not learn about it. Used for log secrecy; viewFor also checks each player's own sight.
   */
  concealed (token, bits, vision) {
    if (!token) return false
    if (token.hidden) return true
    if (token.kind === 'pc') return false
    const { cols } = this.state.map
    if (this.state.fog.enabled && !isAreaRevealed(bits ?? this.visibleFog(), cols, token.x, token.y, token.size)) return true
    const v = vision === undefined ? this.visionBits() : vision
    return Boolean(v) && !isAreaRevealed(v, cols, token.x, token.y, token.size)
  }

  wallsChanged () { this.wallsRev += 1 }

  /**
   * Cells seen with dynamic lighting on (null when off). pid=null: the whole party (every
   * player-controlled token); otherwise that player's tokens, or the party when vision is shared.
   */
  visionBits (pid = null) {
    const s = this.state
    const L = s.settings.lighting
    if (!L?.enabled) return null
    const party = pid == null || L.shared
    const viewers = Object.values(s.tokens).filter(t => (party ? t.ownerId != null || t.kind === 'pc' : t.ownerId === pid))
    const lights = Object.values(s.tokens).filter(t => t.light > 0 && !t.hidden)
    const pick = t => [t.x, t.y, t.size, t.sight, t.darkvision, t.light]
    const key = JSON.stringify([s.map.cols, s.map.rows, L.ambient, this.wallsRev, viewers.map(pick), lights.map(pick)])
    let bits = this.visionCache.get(key)
    if (!bits) {
      bits = computeVision({ cols: s.map.cols, rows: s.map.rows, walls: s.walls, ambient: L.ambient, viewers, lights })
      if (this.visionCache.size >= 16) this.visionCache.delete(this.visionCache.keys().next().value)
      this.visionCache.set(key, bits)
    }
    return bits
  }

  /** With lighting and fog both on, whatever the party sees becomes explored (revealed fog). */
  exploreFog () {
    if (!this.state.fog.enabled) return
    const v = this.visionBits()
    if (!v) return
    const fog = this.fogBits()
    let changed = false
    for (let i = 0; i < fog.length; i++) {
      const next = fog[i] | v[i]
      if (next !== fog[i]) { fog[i] = next; changed = true }
    }
    if (changed) this.state.fog.revealed = encodeFog(fog)
  }

  /** Log options: visible only to the GM (and the given players) when any involved token is concealed. */
  secrecy (tokens, ...alsoVisibleTo) {
    if (!tokens.some(t => this.concealed(t))) return {}
    return { visibleTo: [...new Set([this.state.gmId, ...alsoVisibleTo].filter(Boolean))] }
  }

  clampTokenPosition (t) {
    const { cols, rows } = this.state.map
    t.x = clampInt(t.x, 0, cols - t.size)
    t.y = clampInt(t.y, 0, rows - t.size)
  }

  ensureTokenRoom (n = 1) {
    if (Object.keys(this.state.tokens).length + n > MAX_TOKENS) fail('โทเคนบนแผนที่เต็มแล้ว')
  }

  speedOf (token) {
    const ch = this.characterOf(token)
    return ch ? deriveCharacter(ch).speed : this.state.settings.speed
  }

  /** Legacy player movement shares the same turn allowance as walking a route. */
  checkCombatMove (token, x, y, cost = Math.max(Math.abs(x - token.x), Math.abs(y - token.y))) {
    const c = this.state.combat
    if (!c.active) return
    if (c.order[c.turn]?.tokenId !== token.id) fail('ระหว่างต่อสู้ เดินได้เฉพาะในเทิร์นของตัวเอง')
    if (c.moveUsed > 0) fail('เดินไปแล้วในเทิร์นนี้')
    const speed = this.speedOf(token)
    if (c.moveUsed + cost > speed) fail(`เดินได้อีก ${Math.max(0, speed - c.moveUsed)} ช่องในเทิร์นนี้ (ความเร็ว ${speed})`)
    c.moveUsed += cost
  }

  // ---------- membership ----------
  /**
   * trusted = the connection comes from the host machine itself. Only then may wantGm take the GM seat
   * while the GM is offline, so a remote player can't grab GM during the GM's reconnect.
   */
  join (pid, name, { wantGm = false, trusted = false } = {}) {
    if (!pid) fail('ไม่มีรหัสผู้เล่น')
    if (this.kicked.has(pid)) fail('คุณถูก GM เชิญออกจากห้องนี้')
    const existing = this.state.players[pid]
    const playerName = str(name, 30) || existing?.name || 'นักผจญภัย'
    this.state.players[pid] = { id: pid, name: playerName, connected: true, joinedAt: existing?.joinedAt ?? Date.now() }
    if (!this.state.gmId || (wantGm && trusted && !this.gmConnected())) {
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

  /** State as seen by one player: GM sees everything; others don't see concealed tokens, GM notes or private logs. */
  viewFor (pid) {
    const { mapImage, ...s } = this.state
    const currentTokenId = s.combat.order[s.combat.turn]?.tokenId ?? null
    if (this.isGm(pid)) {
      // party vision lets the GM preview what players see
      const nearby = s.fog.enabled ? this.nearbyVision() : null
      const rawParty = this.visionBits()
      const party = nearby && rawParty ? rawParty.map((byte, i) => byte | nearby[i]) : rawParty
      return { ...s, combat: { ...s.combat, currentTokenId }, vision: party ? encodeFog(party) : '',
        previewFog: nearby ? encodeFog(this.visibleFog(null, nearby)) : '', me: pid, isGm: true }
    }

    const nearby = s.fog.enabled ? this.nearbyVision(pid) : null
    const bits = nearby ? this.visibleFog(pid, nearby) : null
    const rawVision = this.visionBits(pid)
    const vision = nearby && rawVision ? rawVision.map((byte, i) => byte | nearby[i]) : rawVision
    const { cols, rows } = s.map
    const tokens = {}
    for (const [id, t] of Object.entries(s.tokens)) {
      if (t.ownerId !== pid) {
        if (this.concealed(t, bits, null)) continue
        // other players' PCs too: out of my sight means out of view
        if (vision && !isAreaRevealed(vision, cols, t.x, t.y, t.size)) continue
      }
      tokens[id] = redactToken(t, pid)
    }
    // walls and doors only where the player sees (or has explored) the cells beside them
    const known = vision && bits ? vision.map((b, i) => b | bits[i]) : (vision ?? bits)
    const walls = known ? wallsSeen(s.walls, known, cols, rows) : s.walls
    const characters = Object.fromEntries(Object.entries(s.characters)
      .map(([id, c]) => [id, c.ownerId === pid ? c : { ...c, notes: '' }]))
    const order = s.combat.order.filter(o => tokens[o.tokenId])
    return {
      ...s,
      scene: known ? { ...s.scene, points: s.scene.points.filter(p => getCell(known, cols, p.x, p.y)) } : s.scene,
      map: known ? { ...s.map, terrain: terrainWithin(s.map.terrain, cols, rows, (x, y) => getCell(known, cols, x, y)) } : s.map,
      tokens,
      characters,
      log: s.log.filter(e => !e.visibleTo || e.visibleTo.includes(pid)),
      fog: bits ? { ...s.fog, revealed: encodeFog(bits) } : { enabled: false, revealed: '' },
      walls,
      vision: vision ? encodeFog(vision) : '',
      gmNotes: '',
      encounters: [],
      combat: { ...s.combat, order, currentTokenId: tokens[currentTokenId] ? currentTokenId : null },
      me: pid,
      isGm: false
    }
  }

  // ---------- dispatcher ----------
  handleLive (pid, type, payload) {
    if (type === 'attack') return this.handle(pid, 'tactics:attack', payload)
    if (type === 'check') return this.handle(pid, 'tactics:check', payload)
    if (!this.isGm(pid) && !this.state.combat.active &&
        ['token:move', 'hp:adjust', 'token:update', 'door:toggle', 'character:transform'].includes(type)) {
      fail('รอ GM เริ่มเล่นก่อน')
    }
    return this.handle(pid, type, payload)
  }

  handle (pid, type, payload = {}) {
    if (!this.state.players[pid]) fail('ยังไม่ได้เข้าร่วมห้อง')
    const fn = Object.hasOwn(ACTIONS, type) ? ACTIONS[type] : null
    if (!fn) fail(`ไม่รู้จักคำสั่ง ${type}`)
    if (fn.gmOnly && !this.isGm(pid)) fail('คำสั่งนี้สำหรับ GM เท่านั้น')
    const result = fn.call(this, pid, payload ?? {}) ?? null
    this.exploreFog()
    return result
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
      this.system(`💀 ${token.name} ล้มลง!`, this.secrecy([token]))
    } else if (token.hp > 0) {
      token.down = false
    }
  }

  createToken (t) {
    this.ensureTokenRoom()
    const { cols, rows } = this.state.map
    const size = clampInt(t.size ?? 1, 1, MAX_TOKEN_SIZE)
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
      locked: Boolean(t.locked),
      gmNotes: str(t.gmNotes, 1000),
      ...sanitizeTokenVision(t),
      color: t.color ?? '#888888',
      conditions: Array.isArray(t.conditions) ? t.conditions.slice(0, 8).map(c => str(c, 20)).filter(Boolean) : [],
      down: false,
      size,
      x: clampInt(t.x ?? Math.floor(cols / 2), 0, cols - size),
      y: clampInt(t.y ?? Math.floor(rows / 2), 0, rows - size)
    }
    this.state.tokens[token.id] = token
    return token
  }

  /** Full state for the host autosave (everything needed to resume exactly where we were). */
  snapshot () {
    return { version: SAVE_VERSION, kind: 'autosave', savedAt: new Date().toISOString(), state: this.state }
  }

  /** Campaign file (shareable): no players; private whispers/secret rolls only when asked for. */
  exportCampaign ({ includePrivateLog = false } = {}) {
    const { name, characters, tokens, map, mapImage, fog, walls, settings, scene, pendingXp, gmNotes, encounters, log } = this.state
    return {
      version: SAVE_VERSION,
      kind: 'campaign',
      exportedAt: new Date().toISOString(),
      name, characters, tokens, map, mapImage, fog, walls, settings, scene, pendingXp, gmNotes, encounters,
      log: log.filter(e => includePrivateLog || !e.visibleTo).slice(-100)
    }
  }

  /** Load a campaign export, save slot or autosave file of any supported version (players are kept). */
  importCampaign (data) {
    let migrated
    try {
      migrated = migrate(data)
    } catch (err) {
      fail(err.message)
    }
    this.loadSnapshot(migrated.kind === 'autosave' ? migrated.state : migrated)
  }

  /**
   * Load a campaign export (characters/map/tokens/scene) or, with full=true, an autosave
   * (also players, GM, combat order and log). Expects data already migrated; everything is sanitized.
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
    this.state.map = { cols: 20, rows: 14, theme: 'dungeon', terrain: {}, artwork: null }
    this.state.fog = { enabled: false, revealed: fillFog(20, 14, false) }
    this.state.map.artwork = terrainArtwork(data.map?.artwork)
    this.state.mapImage = null
    if (data.map?.artwork === CUSTOM_ARTWORK) {
      const image = sanitizeMapImage(data.mapImage)
      const c = data.map.custom
      const size = image && c && customArtworkSize(c.width, c.height, c.cellPixels)
      if (size) {
        this.state.mapImage = image
        this.state.map.artwork = CUSTOM_ARTWORK
        this.state.map.custom = { id: image.id, ...size }
      }
    }
    if (this.state.map.artwork) {
      if (data.map.imageGrid === true) this.state.map.imageGrid = true
      if (data.map.areaLocked === true) this.state.map.areaLocked = true
    }
    ACTIONS['map:set'].call(this, null, data.map ?? {})
    this.state.map.ready = Boolean(data.map) && data.map.ready !== false
    const { cols, rows } = this.state.map
    this.state.map.terrain = terrainWithin(data.map?.terrain, cols, rows)
    this.state.fog = { enabled: Boolean(data.fog?.enabled), revealed: encodeFog(decodeFog(data.fog?.revealed, cols, rows)) }
    this.state.walls = sanitizeWalls(data.walls, cols, rows)
    this.wallsChanged()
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
        refId: t.refId ? str(t.refId, 20) : null,
        rank: t.rank == null ? null : clampInt(t.rank, 1, 5),
        kind: ['pc', 'npc', 'monster'].includes(t.kind) ? t.kind : 'monster'
      })
      created.down = created.hp === 0
    }
    for (const character of Object.values(chars)) {
      if (character.formsApproved && character.activeFormId) this.syncFormStats(character)
    }
    this.state.scene = { title: str(data.scene?.title, 80), text: str(data.scene?.text, 3000), islandId: str(data.scene?.islandId, 10) || null, objective: sceneObjective(data.scene?.objective) }
    const points = Array.isArray(data.scene?.points) ? data.scene.points : []
    this.state.scene.points = points.slice(0, 30).filter(p => onMap(p, this.state.map) && str(p.title, 80))
      .map(p => ({ id: uid('point'), title: str(p.title, 80), x: p.x, y: p.y, done: p.done === true, doorId: str(p.doorId, 64) || null }))
    this.state.settings = sanitizeSettings(data.settings)
    this.state.gmNotes = str(data.gmNotes, 5000)
    this.state.encounters = sanitizeEncounters(data.encounters)
    this.state.pendingXp = clampInt(data.pendingXp ?? 0, 0, 1_000_000)
    this.state.name = str(data.name, 60) || this.state.name
    this.state.combat = emptyCombat()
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
        order,
        moveUsed: clampInt(data.combat.moveUsed ?? 0, 0, 1000),
        actionUsed: data.combat.actionUsed === true
      }
    }
    this.state.log = (Array.isArray(data.log) ? data.log : [])
      .filter(e => e && typeof e === 'object' && typeof e.type === 'string')
      .slice(-LOG_LIMIT)
      .map(e => ({
        ...e,
        text: str(e.text, 3000),
        detail: e.detail === undefined ? undefined : str(e.detail, 1000),
        visibleTo: Array.isArray(e.visibleTo) ? e.visibleTo.map(String) : undefined,
        card: e.card && typeof e.card === 'object' && !Array.isArray(e.card) ? e.card : undefined,
        dice: Array.isArray(e.dice)
          ? e.dice.slice(0, 24).map(f => ({ sides: clampInt(f?.sides, 2, 1000), value: clampInt(f?.value, 1, 1000), kept: f?.kept !== false }))
          : undefined
      }))
  }

  announceTurn () {
    const c = this.state.combat
    c.moveUsed = 0
    c.actionUsed = false
    const entry = c.order[c.turn]
    const t = entry && this.state.tokens[entry.tokenId]
    if (!t) return
    this.system(t.down ? `(${t.name} หมดสติ ข้ามตา)` : `▶️ ตาของ ${t.name}`, this.secrecy([t]))
  }

  pruneCombat () {
    const c = this.state.combat
    if (!c.active) return
    const currentId = c.order[c.turn]?.tokenId
    c.order = c.order.filter(o => this.state.tokens[o.tokenId])
    const idx = c.order.findIndex(o => o.tokenId === currentId)
    c.turn = idx >= 0 ? idx : Math.min(c.turn, Math.max(0, c.order.length - 1))
    if (!c.order.length) ACTIONS['combat:end'].call(this)
    else if (idx < 0) this.announceTurn()
  }

  resolveAttackTarget (attacker, target, ch, skill, cost, pid, coverOrigin, radius) {
    // Support skills narrate their effects; healing skills restore HP.
    if (skill && (skill.kind === 'support' || skill.kind === 'passive')) {
      if (isHealingSkill(skill)) {
        const who = target ?? attacker
        const d = deriveCharacter(ch)
        const r = this.roll(skillDamageDice(skill, d.primaryMod))
        const amount = Math.max(1, r.total)
        this.applyHp(who, who.hp + amount)
        return this.pushLog({
          type: 'action', from: attacker.name, text: `💚 ${attacker.name} ใช้ ${skill.name} รักษา ${who.name} +${amount} HP`,
          detail: `${r.text} · -${cost} EP`,
          card: {
            kind: 'heal', title: skill.name, actor: attacker.name, target: who.name, tier: skill.tier, cost,
            effect: skill.effect, amount: { total: amount, detail: r.text }
          },
          dice: diceFaces(r),
          ...this.secrecy([attacker, who], pid)
        })
      }
      return this.pushLog({
        type: 'action', from: attacker.name, text: `✨ ${attacker.name} ใช้ ${skill.name}${target ? ` กับ ${target.name}` : ''}`,
        detail: `${skill.effect} · -${cost} EP (GM ตัดสินผล)`,
        card: { kind: 'effect', title: skill.name, actor: attacker.name, target: target?.name ?? null, tier: skill.tier, cost, effect: skill.effect },
        ...this.secrecy([attacker, target], pid)
      })
    }

    const prof = this.attackProfile(attacker, skill)
    const atk = this.roll(`1d20${prof.bonus ? fmtMod(prof.bonus) : ''}`)
    const nat = naturalD20(atk)
    const crit = nat === 20
    const coverBonus = attackCoverBonus(this.state.map, this.state.walls, coverOrigin, target, radius ? { ...skill, range: radius } : skill)
    const targetAc = target.ac + coverBonus
    const hit = nat !== 1 && (crit || atk.total >= targetAc)
    let dmgText = ''
    let dmg = 0
    let dmgRoll = null
    if (hit) {
      dmgRoll = this.roll(prof.dmg, { crit })
      dmg = Math.max(1, dmgRoll.total)
      this.applyHp(target, target.hp - dmg)
      dmgText = `${dmgRoll.text} = ${dmg}`
    }
    const outcome = crit ? 'crit' : hit ? 'hit' : nat === 1 ? 'fumble' : 'miss'
    const verdict = { crit: '💥 คริติคอล!', hit: '🎯 โดน', fumble: '❌ พลาดอย่างแรง', miss: '🛡️ พลาด' }[outcome]
    return this.pushLog({
      type: 'action',
      from: attacker.name,
      text: `⚔️ ${attacker.name} → ${target.name} (${prof.label}) ${verdict}${hit ? ` ${dmg} ดาเมจ` : ''}`,
      detail: `ทอย ${atk.text} = ${atk.total} vs AC ${targetAc}${coverBonus ? ` (+${coverBonus} ที่กำบัง)` : ''}${dmgText ? ` · ดาเมจ ${dmgText}` : ''}${cost ? ` · -${cost} EP` : ''}`,
      card: {
        kind: skill ? 'skill' : 'attack', title: prof.label, actor: attacker.name, target: target.name,
        tier: skill?.tier ?? null, cost, effect: skill?.effect ?? null, outcome,
        roll: { total: atk.total, detail: atk.text, nat, vs: targetAc },
        damage: dmgRoll ? { total: dmg, detail: dmgRoll.text } : null
      },
      dice: diceFaces([atk, dmgRoll].filter(Boolean)),
      ...this.secrecy([attacker, target], pid)
    })
  }

  spendSkill (ch, skill) {
    const cost = TIER_COST[skill.tier] ?? 1
    if (skill.kind === 'ultimate' && ch.ultimateUsed) fail('ใช้ท่าไม้ตายไปแล้ว ต้องพักยาวก่อน')
    if (ch.ep < cost) fail(`พลังงานไม่พอ (ต้องใช้ ${cost} EP)`)
    ch.ep -= cost
    if (skill.kind === 'ultimate') ch.ultimateUsed = true
    return cost
  }

  syncFormStats (character) {
    const stats = deriveCharacter(character)
    character.hp = Math.min(character.hp, stats.maxHp)
    character.ep = Math.min(character.ep, stats.maxEp)
    for (const token of Object.values(this.state.tokens)) {
      if (token.characterId !== character.id) continue
      Object.assign(token, {
        hp: character.hp, maxHp: stats.maxHp, ac: stats.ac,
        init: stats.initiative, down: character.hp === 0
      })
    }
  }
}

// Each action: function(pid, payload) bound to the Room. Set .gmOnly = true to restrict.
// Token, GM-tool and fog actions live in ./actions/*.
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
      expr: r.expr, total: r.total, detail: r.text, nat: naturalD20(r), secret: Boolean(secret), visibleTo,
      dice: diceFaces(r)
    })
  },

  /** Ability check from the character sheet: d20 + ability modifier, shown as a chat card. */
  'tactics:check' (pid, payload) {
    const combat = this.state.combat
    if (!combat.active) fail('รอ GM เริ่มเล่นก่อน')
    if (this.state.tokens[combat.order[combat.turn]?.tokenId]?.characterId !== payload.characterId) {
      fail('ทอยเช็กได้ในเทิร์นของตัวเอง')
    }
    return ACTIONS.check.call(this, pid, payload)
  },

  check (pid, { characterId, ability, secret }) {
    const ch = this.state.characters[characterId] ?? fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && ch.ownerId !== pid) fail('ทอยได้เฉพาะตัวละครของตัวเอง')
    const isInit = ability === 'init'
    const a = ABILITIES.find(x => x.key === ability)
    if (!a && !isInit) fail('ไม่รู้จักค่าความสามารถนี้')
    const bonus = isInit ? deriveCharacter(ch).initiative : mod(combatAbilities(ch)[a.key])
    const r = this.roll(`1d20${bonus ? fmtMod(bonus) : ''}`)
    const title = isInit ? 'Initiative' : `ทดสอบ ${a.short}`
    const nat = naturalD20(r)
    return this.pushLog({
      type: 'action', from: ch.name, fromId: pid,
      text: `🎲 ${ch.name} ${title}: ${r.total}`,
      detail: r.text,
      card: { kind: 'check', title, actor: ch.name, roll: { total: r.total, detail: r.text, nat } },
      dice: diceFaces(r),
      ...(secret ? { visibleTo: [...new Set([pid, this.state.gmId].filter(Boolean))] } : {})
    })
  },

  'character:save' (pid, { character, libraryProfile }) {
    const gm = this.isGm(pid)
    const incoming = sanitizeCharacter(character)
    const existing = incoming.id ? this.state.characters[incoming.id] : null
    if (existing) {
      if (!gm && existing.ownerId !== pid) fail('แก้ไขได้เฉพาะตัวละครของตัวเอง')
      incoming.ownerId = gm ? (incoming.ownerId ?? existing.ownerId) : existing.ownerId
      incoming.portrait = existing.portrait
      incoming.fullPortrait = existing.fullPortrait
      incoming.forms = existing.forms
      incoming.activeFormId = existing.activeFormId
      incoming.formsApproved = existing.formsApproved
      // players can't grant themselves progress, resources or better stats; only the GM changes those
      if (!gm) for (const k of PLAYER_LOCKED_FIELDS) incoming[k] = structuredClone(existing[k])
    } else {
      delete incoming.portrait
      delete incoming.fullPortrait
      delete incoming.forms
      delete incoming.activeFormId
      delete incoming.formsApproved
      if (Object.keys(this.state.characters).length >= MAX_CHARACTERS) fail('ตัวละครเต็มแล้ว')
      incoming.id = uid('c')
      incoming.ownerId = gm ? (incoming.ownerId ?? pid) : pid
      if (!gm) Object.assign(incoming, { level: 1, xp: 0, hp: null, ep: null, ultimateUsed: false })
    }
    const fixed = sanitizeCharacter(incoming)
    if (!existing && libraryProfile) {
      setCharacterPortraits(fixed, libraryProfile.portrait ?? null, libraryProfile.fullPortrait)
      const forms = sanitizeCharacterForms(libraryProfile.forms)
      if (forms.length) {
        fixed.forms = forms
        if (gm) fixed.formsApproved = true
      }
    }
    if (!gm) {
      const checkSkills = !existing || JSON.stringify(fixed.skills) !== JSON.stringify(existing.skills)
      const err = playerCharacterError(fixed, { isNew: !existing, checkSkills })
      if (err) fail(err)
    }
    if (!existing) this.system(`✨ ${this.playerName(pid)} สร้างตัวละคร ${fixed.name}`)
    this.state.characters[fixed.id] = fixed
    // keep linked tokens in sync
    const d = deriveCharacter(fixed)
    for (const t of Object.values(this.state.tokens)) {
      if (t.characterId === fixed.id) Object.assign(t, {
        name: fixed.name, maxHp: d.maxHp, hp: fixed.hp, ac: d.ac, init: d.initiative,
        down: fixed.hp === 0, color: fixed.color, ownerId: fixed.ownerId
      })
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

  'character:portrait' (pid, { id, portrait, fullPortrait, forms }) {
    const character = Object.hasOwn(this.state.characters, id) && this.state.characters[id]
    if (!character) fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && character.ownerId !== pid) fail('แก้ไขได้เฉพาะตัวละครของตัวเอง')
    setCharacterPortraits(character, portrait, fullPortrait)
    if (forms !== undefined) {
      const nextForms = sanitizeCharacterForms(forms)
      const changed = JSON.stringify(nextForms) !== JSON.stringify(character.forms ?? [])
      if (nextForms.length) character.forms = nextForms
      else delete character.forms
      if (nextForms.length && this.isGm(pid)) character.formsApproved = true
      else if (changed) delete character.formsApproved
      if (!nextForms.some(form => form.id === character.activeFormId)) delete character.activeFormId
      this.syncFormStats(character)
    }
    return { id }
  },

  'character:transform' (pid, { id, formId }) {
    const character = Object.hasOwn(this.state.characters, id) && this.state.characters[id]
    if (!character) fail('ไม่พบตัวละคร')
    if (!this.isGm(pid) && character.ownerId !== pid) fail('แก้ไขได้เฉพาะตัวละครของตัวเอง')
    if (formId === null) delete character.activeFormId
    else {
      if (!character.forms?.some(form => form.id === formId)) fail('ไม่พบร่างแปลง')
      character.activeFormId = formId
    }
    this.syncFormStats(character)
    return { id, formId }
  },

  'character:approve-forms' (pid, { id }) {
    if (!this.isGm(pid)) fail('คำสั่งนี้สำหรับ GM เท่านั้น')
    const character = Object.hasOwn(this.state.characters, id) && this.state.characters[id]
    if (!character?.forms?.length) fail('ไม่พบร่างแปลง')
    character.formsApproved = true
    this.syncFormStats(character)
    return { id }
  },

  /** Weapon attack or skill use. Resolves the roll on the server. */
  'tactics:attack' (pid, payload) {
    if (!this.state.combat.active) fail('รอ GM เริ่มเล่นก่อน')
    return ACTIONS.attack.call(this, pid, payload, true)
  },

  attack (pid, { attackerId, targetId, skillId, center }, tactical = false) {
    const attacker = this.getToken(attackerId)
    if (!this.canControlToken(pid, attacker)) fail('สั่งได้เฉพาะโทเคนของตัวเอง')
    if (attacker.down) fail(`${attacker.name} หมดสติอยู่`)
    const { combat, map, walls } = this.state
    if (combat.active) {
      if (combat.order[combat.turn]?.tokenId !== attacker.id) fail('โจมตีหรือใช้สกิลได้ในเทิร์นของตัวเอง')
      if (combat.actionUsed) fail('ใช้ Action ของเทิร์นนี้แล้ว')
    }
    const ch = this.characterOf(attacker)
    let skill = null
    if (skillId) {
      if (!ch) fail('โทเคนนี้ไม่มีสกิล')
      skill = combatSkills(ch).find(s => s.id === skillId) ?? fail('ตัวละครไม่มีสกิลนี้')
    }
    const radius = tactical ? skillRadius(skill) : 0
    const support = skill?.kind === 'support'
    if (skill?.kind === 'passive') fail('สกิลติดตัวทำงานอัตโนมัติ ไม่ต้องกดใช้')
    let targets = [targetId ? this.getToken(targetId) : null]
    let coverOrigin = attacker
    if (tactical) {
      const visible = this.isGm(pid) ? this.state.tokens : this.viewFor(pid).tokens
      const range = attackCells(map, walls, attacker, skill)
      if (radius) {
        if (!Number.isInteger(center?.x) || !Number.isInteger(center?.y) || !range.has(cellKey(center.x, center.y))) {
          fail('เลือกช่องศูนย์กลางที่อยู่ในระยะ')
        }
        const area = skillArea(map, walls, center, radius)
        targets = Object.values(this.state.tokens).filter(token => visible[token.id] && canTargetAttack(attacker, token, skill, area))
        if (!targets.length) fail('ไม่มีเป้าหมายในพื้นที่สกิล')
        coverOrigin = { ...center, size: 1 }
      } else if (!targets[0] || !visible[targets[0].id] || !canTargetAttack(attacker, targets[0], skill, range)) {
        fail('เลือกเป้าหมายที่อยู่ในระยะและมองเห็นได้')
      }
    }
    if (!support) {
      if (!targets[0]) fail('เลือกเป้าหมายก่อน')
      if (targets[0].id === attacker.id) fail('โจมตีตัวเองไม่ได้')
    }
    const cost = skill ? this.spendSkill(ch, skill) : 0
    if (combat.active) combat.actionUsed = true
    let result
    for (let i = 0; i < targets.length; i++) {
      result = this.resolveAttackTarget(attacker, targets[i], ch, skill, i === 0 ? cost : 0, pid, coverOrigin, radius)
    }
    return result
  },

  'combat:start' () {
    if (this.state.combat.active) fail('กำลังอยู่ในการต่อสู้')
    const tokens = Object.values(this.state.tokens).filter(t => !t.down)
    if (!tokens.length) fail('ไม่มีโทเคนบนแผนที่')
    const order = tokens.map(t => {
      const r = this.roll(`1d20${t.init ? fmtMod(t.init) : ''}`)
      return { tokenId: t.id, init: r.total, tie: this.rng() }
    }).sort((a, b) => b.init - a.init || b.tie - a.tie).map(({ tokenId, init }) => ({ tokenId, init }))
    this.state.combat = { ...emptyCombat(), active: true, round: 1, order }
    const visibleOrder = order.filter(o => !this.concealed(this.state.tokens[o.tokenId]))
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
    this.state.combat = emptyCombat()
    this.system('🏳️ จบการต่อสู้')
  },

  'scene:set' (pid, { title, text, islandId, theme }) {
    this.state.scene = { ...this.state.scene, title: str(title, 80), text: str(text, 3000), islandId: str(islandId, 10) || null, announcementId: uid('scene') }
    if (theme && MAP_THEMES[theme]) this.state.map.theme = theme
    this.pushLog({ type: 'narration', from: 'GM', text: `📜 ${this.state.scene.title}${this.state.scene.text ? '\n' + this.state.scene.text : ''}` })
  },

  'scene:objective:set' (pid, { title, total }) {
    const previous = this.state.scene.objective
    const progress = previous?.title === str(title, 120) ? previous.progress : 0
    this.state.scene.objective = sceneObjective({ title, total, progress })
  },

  'scene:objective:step' (pid, { delta }) {
    const objective = this.state.scene.objective
    if (!objective || (delta !== -1 && delta !== 1)) return
    objective.progress = clampInt(objective.progress + delta, 0, objective.total)
  },

  'scene:point:add' (pid, { title, x, y, doorId }) {
    const { map, scene, walls } = this.state
    if (map.ready === false || !onMap({ x, y }, map)) fail('เลือกช่องบนแผนที่ก่อน')
    title = str(title, 80)
    if (!title) fail('กรุณาตั้งชื่อจุดโต้ตอบ')
    if (scene.points.length >= 30) fail('วางได้สูงสุด 30 จุด')
    if (scene.points.some(p => p.x === x && p.y === y)) fail('ช่องนี้มีจุดโต้ตอบแล้ว')
    if (doorId && !walls.some(w => w.id === doorId && w.door && distanceToWall(x + .5, y + .5, w) <= .71)) fail('วางจุดในช่องติดประตูที่เลือก')
    const id = uid('point')
    scene.points.push({ id, title, x, y, doorId: doorId || null, done: false })
    return { id }
  },

  'scene:point:remove' (pid, { id }) {
    this.state.scene.points = this.state.scene.points.filter(p => p.id !== id)
  },

  'scene:point:use' (pid, { id, tokenId }) {
    const { combat, scene, map, walls } = this.state
    const token = this.getToken(tokenId)
    if (!this.canControlToken(pid, token) || token.down) fail('ตัวละครนี้โต้ตอบไม่ได้')
    if (!combat.active || combat.order[combat.turn]?.tokenId !== tokenId) fail('โต้ตอบได้ในเทิร์นของตัวเอง')
    if (combat.actionUsed) fail('ใช้ Action ของเทิร์นนี้แล้ว')
    const point = this.viewFor(pid).scene.points.find(p => p.id === id)
    if (!point || point.done) fail('จุดนี้ใช้ไม่ได้แล้ว')
    if (!attackCells(map, walls, token, null).has(cellKey(point.x, point.y))) fail('ต้องอยู่ในระยะ 1 ช่องและไม่มีสิ่งกีดขวาง')
    if (point.doorId) {
      const door = walls.find(w => w.id === point.doorId && w.door)
      if (!door) fail('ไม่พบประตูที่เชื่อมไว้')
      door.open = true
      door.locked = false
      this.wallsChanged()
    }
    point.done = true
    combat.actionUsed = true
    if (scene.objective) scene.objective.progress = Math.min(scene.objective.total, scene.objective.progress + 1)
    this.system(`✦ ${token.name} · ${point.title}`)
    return { id }
  },

  narrate (pid, { text }) {
    const t = str(text, 2000)
    if (t) this.pushLog({ type: 'narration', from: 'GM', text: t })
  },

  'map:set' (pid, { cols, rows, theme, originX, originY, ready }) {
    const m = this.state.map
    const before = { cols: m.cols, rows: m.rows }
    const artwork = mapArtworkSize(m)
    const { cols: maxCols, rows: maxRows } = mapGridLimits(m)
    if (cols !== undefined) m.cols = clampInt(cols, Math.min(6, maxCols), maxCols)
    if (rows !== undefined) m.rows = clampInt(rows, Math.min(6, maxRows), maxRows)
    if (theme && MAP_THEMES[theme]) m.theme = theme
    if (ready === true) m.ready = true
    if (artwork) {
      m.originX = clampInt(originX ?? m.originX ?? 0, 0, Math.max(0, artwork.cols - m.cols))
      m.originY = clampInt(originY ?? m.originY ?? 0, 0, Math.max(0, artwork.rows - m.rows))
    }
    if (m.cols !== before.cols || m.rows !== before.rows) {
      this.state.scene.points = this.state.scene.points.filter(p => onMap(p, m))
      m.terrain = terrainWithin(m.terrain, m.cols, m.rows)
      this.state.fog.revealed = resizeFog(this.state.fog.revealed, before.cols, before.rows, m.cols, m.rows)
      const inside = w => Math.max(w.x1, w.x2) <= m.cols && Math.max(w.y1, w.y2) <= m.rows
      this.state.walls = (this.state.walls ?? []).filter(inside)
      this.wallsChanged()
    }
    for (const t of Object.values(this.state.tokens)) this.clampTokenPosition(t)
  },

  'terrain:preset' (pid, { preset }) {
    if (typeof preset !== 'string' || !Object.hasOwn(TERRAIN_PRESETS, preset)) fail('ไม่พบแผนที่สำเร็จรูป')
    const map = this.state.map
    map.artwork = terrainArtwork(preset)
    map.ready = true
    delete map.custom
    this.state.mapImage = null
    delete map.region
    delete map.originX
    delete map.originY
    delete map.areaLocked
    map.imageGrid = true
    const { cols, rows } = mapArtworkSize(map)
    ACTIONS['map:set'].call(this, pid, { cols, rows })
    map.terrain = {}
    this.state.scene.points = []
  },

  'map:upload' (pid, { mime, data, width, height, cellPixels } = {}) {
    const size = customArtworkSize(width, height, cellPixels)
    if (!size) fail('ขนาดภาพไม่ตรงเงื่อนไข: ต้องได้ตาราง 6–120 × 6–100 ช่อง')
    const image = buildMapImage(mime, data)
    const map = this.state.map
    this.state.mapImage = image
    map.artwork = CUSTOM_ARTWORK
    map.custom = { id: image.id, ...size }
    map.ready = true
    delete map.region
    delete map.originX
    delete map.originY
    delete map.areaLocked
    map.imageGrid = true
    ACTIONS['map:set'].call(this, pid, { cols: size.cols, rows: size.rows })
    map.terrain = {}
    this.state.scene.points = []
    this.system('🗺️ GM อัปโหลดแผนที่ใหม่')
  },

  'map:play-area' (pid, { cols, rows, originX, originY }) {
    const map = this.state.map
    if (!map.artwork) fail('เลือกภาพแผนที่ก่อนกำหนดเขตเล่น')
    if (![cols, rows, originX, originY].every(Number.isInteger)) fail('กรอบพื้นที่เล่นไม่ถูกต้อง')
    map.areaLocked = true
    if (originX !== (map.originX ?? 0) || originY !== (map.originY ?? 0)) this.state.scene.points = []
    ACTIONS['map:set'].call(this, pid, { cols, rows, originX, originY })
  },

  'terrain:paint' (pid, { kind, cells }) {
    if (kind !== null && (typeof kind !== 'string' || !Object.hasOwn(TERRAIN, kind))) fail('ไม่พบภูมิประเทศชนิดนี้')
    if (!Array.isArray(cells) || !cells.length) fail('ยังไม่ได้เลือกช่อง')
    const { cols, rows, terrain } = this.state.map
    for (const cell of cells.slice(0, cols * rows)) {
      if (!Array.isArray(cell)) continue
      const [x, y] = cell
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= cols || y >= rows) continue
      const key = `${x},${y}`
      if (kind === null) delete terrain[key]
      else terrain[key] = kind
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
        this.syncFormStats(ch)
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

  'room:export' (pid, { includePrivateLog } = {}) {
    return this.exportCampaign({ includePrivateLog: Boolean(includePrivateLog) })
  },

  'room:import' (pid, { data }) {
    this.importCampaign(data)
    this.system('📂 โหลดแคมเปญจากไฟล์เซฟแล้ว')
  }
}

for (const k of ['combat:start', 'combat:end', 'scene:set', 'scene:objective:set', 'scene:objective:step', 'scene:point:add', 'scene:point:remove', 'narrate', 'map:set', 'rest', 'xp:award',
  'gm:transfer', 'room:rename', 'room:export', 'room:import', 'terrain:preset', 'terrain:paint', 'map:play-area', 'map:upload']) ACTIONS[k].gmOnly = true

Object.assign(ACTIONS, tokenActions, gmActions, fogActions, wallActions)

export { GameError, ACTIONS }

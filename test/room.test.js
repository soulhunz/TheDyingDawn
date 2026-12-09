import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.js'
import { createGameServer } from '../server/gameServer.js'
import { io as connect } from 'socket.io-client'
import { getCell } from '../src/game/fog.js'

const GM = 'gm-player-0001'
const P1 = 'player-one-0001'
const P2 = 'player-two-0001'

function setup (rng = () => 0.5) {
  const room = new Room({ name: 'ทดสอบ', rng })
  room.join(GM, 'GM', { wantGm: true })
  room.join(P1, 'เรน')
  room.join(P2, 'คีรา')
  return room
}

const hero = (over = {}) => ({
  name: 'เรน', source: 'SRC-TEC', abilities: { str: 10, dex: 16, con: 14, int: 12, wis: 10, cha: 8 },
  skills: [
    { id: 'TEC-002', name: 'ปืนพกผลึกไอน้ำ', category: 'Active / Combat', source: 'SRC-TEC', tier: 'Tier 1', effect: 'ยิง' },
    { id: 'DIV-X', name: 'มนต์สมาน', category: 'Support / Utility', source: 'SRC-DIV', tier: 'Tier 1', effect: 'รักษาบาดแผล' }
  ],
  ...over
})

test('large terrain maps support presets, GM paint, fog, and campaign export', () => {
  const room = setup()
  room.handle(GM, 'map:set', { cols: 130, rows: 110 })
  assert.equal(room.state.map.cols, 120)
  assert.equal(room.state.map.rows, 100)
  assert.throws(() => room.handle(P1, 'terrain:preset', { preset: 'worldTree' }), /GM/)
  assert.throws(() => room.handle(P1, 'terrain:paint', { kind: 'rock', cells: [[0, 0]] }), /GM/)

  room.handle(GM, 'terrain:paint', { kind: 'forest', cells: [[0, 0], [119, 99], [120, 100]] })
  assert.equal(room.state.map.terrain['119,99'], 'forest')
  assert.equal(room.state.map.terrain['120,100'], undefined)
  room.handle(GM, 'fog:set', { enabled: true })
  room.handle(GM, 'fog:reveal', { cells: [[0, 0]] })
  assert.deepEqual(room.viewFor(P1).map.terrain, { '0,0': 'forest' })
  assert.equal(room.viewFor(GM).map.terrain['119,99'], 'forest')

  const restored = new Room()
  restored.importCampaign(room.exportCampaign())
  assert.deepEqual(restored.state.map, room.state.map)
  room.handle(GM, 'terrain:paint', { kind: null, cells: [[0, 0]] })
  assert.equal(room.state.map.terrain['0,0'], undefined)
  room.handle(GM, 'map:set', { cols: 20, rows: 14 })
  assert.equal(room.state.map.terrain['119,99'], undefined)
})

test('illustrated presets provide a default size and preserve custom dimensions on restore', () => {
  const room = setup()
  room.handle(GM, 'map:set', { cols: 8, rows: 6 })
  room.handle(GM, 'terrain:preset', { preset: 'worldTree' })
  assert.equal(room.viewFor(P1).map.artwork, 'worldTree')
  assert.equal(room.state.map.cols, 24)
  assert.equal(room.state.map.rows, 14)
  room.handle(GM, 'terrain:paint', { kind: 'rock', cells: [[1, 2]] })
  const restored = new Room()
  restored.importCampaign(room.exportCampaign())
  assert.equal(restored.state.map.artwork, 'worldTree')
  assert.equal(restored.state.map.terrain['1,2'], 'rock')
  for (const preset of ['worldAtlas', 'northernCapital']) {
    assert.throws(() => room.handle(GM, 'terrain:preset', { preset }), /แผนที่สำเร็จรูป/)
  }
  assert.throws(() => room.handle(GM, 'map:region', { region: 'north' }), /ไม่รู้จักคำสั่ง/)
  room.handle(GM, 'terrain:preset', { preset: 'worldTree' })
  assert.equal(room.state.map.cols, 24)
  assert.equal(room.state.map.rows, 14)
  room.handle(GM, 'map:set', { cols: 8, rows: 6 })
  assert.equal(room.state.map.cols, 8)
  assert.equal(room.state.map.rows, 6)
  room.handle(GM, 'terrain:preset', { preset: 'worldTree' })
  assert.equal(room.viewFor(P1).map.artwork, 'worldTree')
  assert.equal(room.state.map.cols, 24)
  assert.equal(room.state.map.rows, 14)
  room.handle(GM, 'map:set', { cols: 8, rows: 6, originX: 2, originY: 0 })
  restored.importCampaign(room.exportCampaign())
  assert.equal(restored.state.map.artwork, 'worldTree')
  assert.equal(restored.state.map.cols, 8)
  assert.equal(restored.state.map.rows, 6)
  assert.equal(restored.state.map.originX, 2)
  assert.equal(restored.state.map.originY, 0)
  room.handle(GM, 'map:set', { originX: 999, originY: -10 })
  assert.equal(room.state.map.originX, 16)
  assert.equal(room.state.map.originY, 0)
  const area = { cols: 6, rows: 6, originX: 3, originY: 0 }
  assert.throws(() => room.handle(P1, 'map:play-area', area), /GM/)
  room.handle(GM, 'map:play-area', area)
  assert.equal(room.viewFor(P1).map.areaLocked, true)
  assert.equal(room.viewFor(P1).map.originX, 3)
  assert.equal(room.viewFor(P1).map.cols, 6)
  restored.importCampaign(room.exportCampaign())
  assert.deepEqual(restored.state.map, room.state.map)
})

test('detailed regions all support the same large artwork area and preserve tactical framing', () => {
  const room = setup()
  for (const preset of ['northernRealm', 'southernExpanse', 'easternRifts', 'westernIsles', 'worldTree']) {
    room.handle(GM, 'terrain:preset', { preset })
    assert.equal(room.state.map.cols, 24)
    assert.equal(room.state.map.rows, 14)
    room.handle(GM, 'map:play-area', { cols: 10, rows: 8, originX: 12, originY: 5 })
    const view = room.viewFor(P1)
    assert.equal(view.map.artwork, preset)
    assert.equal(view.map.originX, 12)
    assert.equal(view.map.originY, 5)
    const restored = new Room()
    restored.importCampaign(room.exportCampaign())
    assert.deepEqual(restored.state.map, view.map)
  }
})

test('old illustrated saves retain their grid and crop coordinates', () => {
  const room = setup()
  const campaign = room.exportCampaign()
  campaign.map = {
    ...campaign.map,
    ready: true,
    artwork: 'southernExpanse',
    areaLocked: true,
    cols: 24,
    rows: 16,
    originX: 405,
    originY: 220
  }
  room.importCampaign(campaign)
  assert.deepEqual(room.state.map, campaign.map)
})

test('first joiner becomes GM, others are players', () => {
  const room = setup()
  assert.equal(room.state.gmId, GM)
  assert.equal(room.viewFor(P1).isGm, false)
})

test('permissions: players cannot run GM actions or touch others\' characters', () => {
  const room = setup()
  assert.throws(() => room.handle(P1, 'token:spawn', { name: 'x', rank: 1 }), /GM/)
  assert.throws(() => room.handle(P1, 'combat:start'), /GM/)
  const { id } = room.handle(P1, 'character:save', { character: hero({ level: 15, xp: 99999 }) })
  assert.equal(room.state.characters[id].level, 1, 'player cannot set own level')
  assert.equal(room.state.characters[id].ownerId, P1)
  assert.throws(() => room.handle(P2, 'character:save', { character: { ...room.state.characters[id], name: 'ขโมย' } }), /ของตัวเอง/)
  assert.throws(() => room.handle(P1, 'token:create', { name: 'hack' }), /ไม่รู้จัก/)
  assert.throws(() => room.handle('stranger-0001', 'chat', { text: 'hi' }), /ยังไม่ได้เข้าร่วม/)
})

test('combat flow: spawn, attack with weapon and skill, EP spent, monster dies, XP awarded', () => {
  const room = setup(() => 0.999) // always roll max -> nat 20 crits
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid, x: 1, y: 1 })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'ปูขโมยเฟือง', rank: 1, x: 2, y: 1 })
  const crab = room.state.tokens[mid]
  assert.equal(crab.maxHp, 12)

  room.handle(GM, 'combat:start')
  assert.equal(room.state.combat.order.length, 2)

  room.handle(P1, 'attack', { attackerId: pc.id, targetId: mid, skillId: 'TEC-002' })
  assert.equal(crab.hp, 0)
  assert.equal(crab.down, true)
  assert.equal(room.state.pendingXp, 50)
  const ch = room.state.characters[cid]
  assert.equal(ch.ep, 7 - 1, 'tier-1 skill costs 1 EP (maxEp = 2 + 2*lvl + DEX mod 3 = 7)')

  assert.throws(() => room.handle(P2, 'attack', { attackerId: pc.id, targetId: mid }), /ของตัวเอง/)

  room.handle(GM, 'xp:award', {})
  assert.equal(room.state.characters[cid].xp, 50)
  assert.equal(room.state.pendingXp, 0)
})

test('healing skill restores HP and miss on low roll', () => {
  const room = setup(() => 0) // always roll 1 -> nat 1 misses
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'ตะขาบ', rank: 2 })
  room.handle(P1, 'attack', { attackerId: pc.id, targetId: mid })
  assert.equal(room.state.tokens[mid].hp, 30, 'nat 1 misses')

  room.handle(GM, 'hp:adjust', { id: pc.id, delta: -5 })
  const before = room.state.tokens[pc.id].hp
  room.handle(P1, 'attack', { attackerId: pc.id, skillId: 'DIV-X' })
  assert.ok(room.state.tokens[pc.id].hp > before)
  assert.equal(room.state.characters[cid].hp, room.state.tokens[pc.id].hp, 'character hp synced')
})

test('hidden tokens and secret rolls are filtered for players', () => {
  const room = setup()
  room.handle(GM, 'token:spawn', { name: 'เงากระซิบ', rank: 3, hidden: true })
  room.handle(GM, 'roll', { expr: '1d20', secret: true })
  room.handle(P1, 'chat', { text: '/gm ผมจะแอบขโมย' })
  const pView = room.viewFor(P1)
  const p2View = room.viewFor(P2)
  assert.equal(Object.keys(pView.tokens).length, 0)
  assert.ok(!pView.log.some(e => e.type === 'roll'))
  assert.ok(pView.log.some(e => e.text?.includes('แอบขโมย')))
  assert.ok(!p2View.log.some(e => e.text?.includes('แอบขโมย')))
  assert.ok(!p2View.log.some(e => e.text?.includes('เงากระซิบ')))
  const gmView = room.viewFor(GM)
  assert.equal(Object.keys(gmView.tokens).length, 1)
  assert.ok(gmView.log.some(e => e.type === 'roll'))
})

test('combat turn order: players can only end their own turn', () => {
  const room = setup()
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  room.handle(P1, 'token:spawnPc', { characterId: cid })
  room.handle(GM, 'token:spawn', { name: 'A', rank: 1 })
  room.handle(GM, 'combat:start')
  const c = room.state.combat
  const current = room.state.tokens[c.order[c.turn].tokenId]
  if (current.ownerId === P1) {
    room.handle(P1, 'combat:next')
    assert.equal(c.turn, 1)
  } else {
    assert.throws(() => room.handle(P1, 'combat:next'), /ตา/)
  }
  room.handle(GM, 'combat:next')
  room.handle(GM, 'combat:next')
  assert.ok(c.round >= 2)
})

test('export/import round trip', () => {
  const room = setup()
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  room.handle(P1, 'token:spawnPc', { characterId: cid })
  room.handle(GM, 'scene:set', { title: 'สลัมชั้นกลาง', text: 'ฝนกรดตก', theme: 'city' })
  const data = JSON.parse(JSON.stringify(room.handle(GM, 'room:export')))
  const room2 = new Room()
  room2.join(GM, 'GM', { wantGm: true })
  room2.handle(GM, 'room:import', { data })
  assert.equal(room2.state.characters[cid].name, 'เรน')
  assert.equal(Object.values(room2.state.tokens)[0].characterId, cid)
  assert.equal(room2.state.map.theme, 'city')
  assert.throws(() => room2.handle(GM, 'room:import', { data: { version: 9 } }), /ไม่ถูกต้อง/)
})

test('socket.io: two clients join, act, and receive filtered state', async () => {
  const s2 = createGameServer({ port: 39991, log: () => {} })
  await s2.start()
  const url = 'http://127.0.0.1:39991'
  const a = connect(url, { transports: ['websocket'], forceNew: true })
  const b = connect(url, { transports: ['websocket'], forceNew: true })
  try {
    const playerTest = { playerId: P1, name: 'เรน', playerTest: true, wantGm: true }
    const tooEarly = await b.timeout(3000).emitWithAck('join', playerTest)
    assert.equal(tooEarly.ok, false)
    assert.equal(s2.room.state.gmId, null)

    const ja = await a.timeout(3000).emitWithAck('join', { playerId: GM, name: 'GM', wantGm: true })
    const reusedGm = await b.timeout(3000).emitWithAck('join', { ...playerTest, playerId: GM })
    assert.equal(reusedGm.ok, false)
    assert.equal(a.connected, true)
    const jb = await b.timeout(3000).emitWithAck('join', playerTest)
    assert.equal(ja.ok, true)
    assert.equal(ja.state.isGm, true)
    assert.equal(jb.ok, true)
    assert.equal(jb.state.isGm, false)
    assert.equal(ja.state.map.artwork, null)
    assert.equal(ja.state.map.ready, false)
    assert.deepEqual(jb.state.map, ja.state.map)

    const receivedMap = new Promise(resolve => b.on('state', s => { if (s.map.ready) resolve(s.map) }))
    const opened = await a.timeout(3000).emitWithAck('action', { type: 'terrain:preset', payload: { preset: 'southernExpanse' } })
    assert.equal(opened.ok, true)
    assert.equal((await receivedMap).artwork, 'southernExpanse')

    const gotState = new Promise(resolve => b.on('state', s => { if (s.log.some(e => e.text === 'สวัสดี')) resolve(s) }))
    const r = await a.timeout(3000).emitWithAck('action', { type: 'chat', payload: { text: 'สวัสดี' } })
    assert.equal(r.ok, true)
    await gotState

    const denied = await b.timeout(3000).emitWithAck('action', { type: 'combat:start' })
    assert.equal(denied.ok, false)
    assert.match(denied.error, /GM/)

    const bad = await b.timeout(3000).emitWithAck('join', { playerId: 'x' })
    assert.equal(bad.ok, false)
  } finally {
    a.close()
    b.close()
    await s2.stop()
  }
})

test('hidden tokens: HP changes, knockouts and attacks stay GM-only', () => {
  const room = setup(() => 0.999)
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'เงาซุ่ม', rank: 1, hidden: true })
  room.handle(GM, 'hp:adjust', { id: mid, delta: -3 })
  room.handle(GM, 'attack', { attackerId: mid, targetId: pc.id })
  room.handle(GM, 'hp:adjust', { id: mid, delta: -100 })
  assert.deepEqual(room.viewFor(P1).log.filter(e => e.text?.includes('เงาซุ่ม')), [])
  assert.ok(room.viewFor(GM).log.filter(e => e.text?.includes('เงาซุ่ม')).length >= 4)
})

test('player view hides monster stats, GM notes and other players\' character notes', () => {
  const room = setup()
  const { id: c1 } = room.handle(P1, 'character:save', { character: hero({ notes: 'ความลับของเรน' }) })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'ปู', rank: 2 })
  room.handle(GM, 'token:update', { id: mid, patch: { gmNotes: 'อ่อนไฟ' } })
  room.handle(GM, 'gm:notes', { text: 'บอสอยู่ชั้นสอง' })
  room.handle(GM, 'encounter:save', { name: 'ปูยักษ์' })
  const p2 = room.viewFor(P2)
  const crab = p2.tokens[mid]
  assert.equal(crab.hp, 30)
  for (const k of ['atk', 'dmg', 'xp', 'refId', 'gmNotes']) assert.equal(k in crab, false, k)
  assert.equal(p2.characters[c1].notes, '')
  assert.equal(room.viewFor(P1).characters[c1].notes, 'ความลับของเรน')
  assert.equal(p2.gmNotes, '')
  assert.deepEqual(p2.encounters, [])
  assert.equal(room.viewFor(GM).tokens[mid].gmNotes, 'อ่อนไฟ')
  assert.equal(room.state.tokens[mid].atk, 5, 'room state itself is untouched')
})

test('character portraits are shared, kept on edit and restored from campaign saves', () => {
  const room = setup()
  const { id } = room.handle(P1, 'character:save', { character: hero() })
  const portrait = 'data:image/jpeg;base64,/9j/4AAQ'
  const fullPortrait = 'data:image/jpeg;base64,/9j/4AAW'
  assert.throws(() => room.handle(P2, 'character:portrait', { id, portrait }), /ของตัวเอง/)
  assert.throws(() => room.handle(P1, 'character:portrait', { id, portrait: 'https://example.com/image' }), /รูปโปรไฟล์/)
  room.handle(P1, 'character:portrait', { id, portrait, fullPortrait })
  room.handle(P1, 'character:save', { character: hero({ id }) })
  assert.equal(room.viewFor(P2).characters[id].portrait, portrait)
  assert.equal(room.viewFor(P2).characters[id].fullPortrait, fullPortrait)
  const restored = new Room()
  restored.importCampaign(room.exportCampaign())
  assert.equal(restored.state.characters[id].portrait, portrait)
  assert.equal(restored.state.characters[id].fullPortrait, fullPortrait)
  room.handle(GM, 'character:portrait', { id, portrait: null })
  assert.equal(room.viewFor(P2).characters[id].portrait, undefined)
  assert.equal(room.viewFor(P2).characters[id].fullPortrait, undefined)
})

test('transformations are shared, preserve character stats and survive campaign restore', () => {
  const room = setup()
  const forms = [
    {
      id: 'form2', name: 'ร่างผลึก', race: 'ร่างผลึกมิติ', characterClass: 'นักเวท', level: 7,
      stats: { ac: 17 }, abilities: { int: 19 }, equipment: 'ผลึกมิติ',
      skills: [{ name: 'พลังผลึก', effect: 'ส่องแสง' }]
    },
    { id: 'form3', name: 'ร่างเงา', skills: [] }
  ]
  const portrait = 'data:image/jpeg;base64,/9j/4AAQ'
  assert.throws(() => room.handle(P1, 'character:save', {
    character: hero(), libraryProfile: { portrait: 'invalid', forms }
  }), /รูปโปรไฟล์/)
  assert.equal(Object.keys(room.state.characters).length, 0)
  const { id } = room.handle(P1, 'character:save', {
    character: hero(), libraryProfile: { portrait, forms }
  })
  assert.equal(room.viewFor(P2).characters[id].portrait, portrait)
  const before = structuredClone(room.state.characters[id])
  assert.throws(() => room.handle(P2, 'character:transform', { id, formId: 'form2' }), /ของตัวเอง/)
  assert.throws(() => room.handle(P1, 'character:transform', { id, formId: 'unknown' }), /ไม่พบร่างแปลง/)
  room.handle(P1, 'character:transform', { id, formId: 'form2' })
  assert.deepEqual(room.state.characters[id], { ...before, activeFormId: 'form2' })
  assert.equal(room.viewFor(P2).characters[id].activeFormId, 'form2')
  assert.deepEqual(room.viewFor(P2).characters[id].forms[0], forms[0])
  const restored = new Room()
  restored.importCampaign(room.exportCampaign())
  assert.equal(restored.state.characters[id].activeFormId, 'form2')
  assert.deepEqual(restored.state.characters[id].forms[0], forms[0])
  room.handle(P1, 'character:transform', { id, formId: null })
  assert.deepEqual(room.state.characters[id], before)
  room.handle(GM, 'character:transform', { id, formId: 'form3' })
  room.handle(P1, 'character:portrait', { id, portrait: null, forms: [] })
  assert.equal(room.state.characters[id].forms, undefined)
  assert.equal(room.state.characters[id].activeFormId, undefined)
})

test('players cannot refill EP/HP, reset ultimates or raise stats via character:save', () => {
  const room = setup(() => 0.999)
  const { id } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: id })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'A', rank: 5 })
  room.handle(P1, 'attack', { attackerId: pc.id, targetId: mid, skillId: 'TEC-002' })
  room.handle(GM, 'hp:adjust', { id: pc.id, delta: -4 })
  const before = structuredClone(room.state.characters[id])
  room.handle(P1, 'character:save', {
    character: {
      ...before, name: 'เรนใหม่', hp: 999, ep: 999, ultimateUsed: false, level: 20, armor: 10,
      source: 'SRC-MNA', raceId: 'RAC06', abilities: { ...before.abilities, dex: 30 }
    }
  })
  const after = room.state.characters[id]
  assert.equal(after.name, 'เรนใหม่', 'cosmetic edits still work')
  for (const k of ['hp', 'ep', 'level', 'armor', 'source', 'raceId', 'abilities']) assert.deepEqual(after[k], before[k], k)
  room.handle(GM, 'character:save', { character: { ...after, armor: 5 } })
  assert.equal(room.state.characters[id].armor, 5, 'the GM can still change stats')
})

test('players: skill count/tier and starting stats are validated on the server', () => {
  const room = setup()
  const t2 = { id: 'TEC-010', name: 'ปืนใหญ่', category: 'Active / Combat', source: 'SRC-TEC', tier: 'Tier 2', effect: 'ยิง' }
  assert.throws(() => room.handle(P1, 'character:save', { character: hero({ skills: [t2] }) }), /Tier 2/)
  const many = [1, 2, 3, 4].map(i => ({ id: `TEC-00${i}`, name: `s${i}`, category: 'Active / Combat', source: 'SRC-TEC', tier: 'Tier 1', effect: '' }))
  room.handle(P1, 'character:save', { character: hero({ skills: many }) }) // human: 3 + 1 race slot
  assert.throws(() => room.handle(P1, 'character:save', { character: hero({ skills: [...many, { ...many[0], id: 'TEC-009' }] }) }), /สูงสุด 4/)
  assert.throws(() => room.handle(P1, 'character:save', { character: hero({ abilities: { str: 20, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }) }), /3–18/)
  assert.throws(() => room.handle(P1, 'character:save', { character: hero({ armor: 5 }) }), /เกราะ/)

  const { id } = room.handle(GM, 'character:save', { character: hero({ skills: [t2], armor: 5, level: 3 }) })
  room.handle(GM, 'character:save', { character: room.state.characters[id] })
  assert.equal(room.state.characters[id].skills[0].tier, 2, 'tier survives a second save')
})

test('a remote player cannot take the GM seat while the GM is offline; the host machine can', () => {
  const room = setup()
  room.disconnect(GM)
  room.join(P1, 'เรน', { wantGm: true })
  assert.equal(room.state.gmId, GM)
  room.join(P2, 'คีรา', { wantGm: true, trusted: true })
  assert.equal(room.state.gmId, P2)
})

test('tokens: size, lock, duplicate, reveal and combat movement limits', () => {
  const room = setup()
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid, x: 0, y: 0 })
  const { ids: [big] } = room.handle(GM, 'token:spawn', { name: 'ยักษ์', rank: 3, size: 3, x: 19, y: 13, hidden: true })
  assert.deepEqual([room.state.tokens[big].x, room.state.tokens[big].y], [17, 11], 'large token kept inside the map')
  const { id: copyId } = room.handle(GM, 'token:duplicate', { id: big })
  assert.equal(room.state.tokens[copyId].name, 'ยักษ์ 2')
  assert.equal(room.state.tokens[copyId].size, 3)
  assert.throws(() => room.handle(GM, 'token:duplicate', { id: pc.id }), /ผู้เล่น/)
  assert.throws(() => room.handle(P1, 'token:duplicate', { id: big }), /GM/)
  room.handle(GM, 'token:reveal', {})
  assert.equal(Object.values(room.state.tokens).filter(t => t.hidden).length, 0)

  room.handle(GM, 'token:update', { id: pc.id, patch: { locked: true } })
  assert.throws(() => room.handle(P1, 'token:move', { id: pc.id, x: 1, y: 0 }), /ล็อก/)
  room.handle(GM, 'token:update', { id: pc.id, patch: { locked: false } })

  room.handle(GM, 'settings:set', { enforceTurnMove: true })
  room.handle(GM, 'combat:start')
  const c = room.state.combat
  while (c.order[c.turn].tokenId !== pc.id) room.handle(GM, 'combat:next')
  room.handle(P1, 'token:move', { id: pc.id, x: 4, y: 0 })
  assert.throws(() => room.handle(P1, 'token:move', { id: pc.id, x: 7, y: 0 }), /อีก 2 ช่อง/)
  room.handle(P1, 'token:move', { id: pc.id, x: 6, y: 1 })
  room.handle(GM, 'combat:next')
  assert.throws(() => room.handle(P1, 'token:move', { id: pc.id, x: 5, y: 1 }), /เทิร์นของตัวเอง/)
  room.handle(GM, 'token:move', { id: pc.id, x: 0, y: 0 })
  assert.equal(room.state.tokens[pc.id].x, 0, 'the GM is never limited')
})

test('GM can kick a player; they cannot rejoin until the room restarts', () => {
  const room = setup()
  assert.throws(() => room.handle(P1, 'player:kick', { playerId: P2 }), /GM/)
  assert.throws(() => room.handle(GM, 'player:kick', { playerId: GM }), /GM/)
  assert.equal(room.handle(GM, 'player:kick', { playerId: P2 }).kickedId, P2)
  assert.equal(room.state.players[P2].connected, false)
  assert.throws(() => room.join(P2, 'คีรา'), /เชิญออก/)
})

test('encounters: save the monsters on the map and spawn them again', () => {
  const room = setup()
  room.handle(GM, 'token:spawn', { name: 'โจร', rank: 1, count: 3, x: 2, y: 3 })
  const { id } = room.handle(GM, 'encounter:save', { name: 'ซุ่มโจร' })
  for (const t of Object.values(room.state.tokens)) room.handle(GM, 'token:remove', { id: t.id })
  const { ids } = room.handle(GM, 'encounter:spawn', { id, x: 10, y: 5 })
  assert.deepEqual(ids.map(i => [room.state.tokens[i].x, room.state.tokens[i].y]), [[10, 5], [11, 5], [12, 5]])
  assert.deepEqual(ids.map(i => room.state.tokens[i].hp), [12, 12, 12])
  room.handle(GM, 'encounter:delete', { id })
  assert.equal(room.state.encounters.length, 0)
})

test('fog of war: players only see creatures on revealed cells; PCs stay visible', () => {
  const room = setup()
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid, x: 0, y: 0 })
  const { ids: [m] } = room.handle(GM, 'token:spawn', { name: 'หมาป่า', rank: 1, x: 5, y: 5 })
  room.handle(GM, 'fog:set', { enabled: true })
  assert.ok(room.viewFor(P2).tokens[pc.id])
  assert.equal(room.viewFor(P2).tokens[m], undefined)
  assert.ok(room.viewFor(GM).tokens[m])
  room.handle(GM, 'hp:adjust', { id: m, delta: -1 })
  assert.ok(!room.viewFor(P2).log.some(e => e.text?.includes('เสีย 1 HP')), 'HP change in fog is GM-only')

  room.handle(GM, 'fog:reveal', { cells: [[5, 5]] })
  assert.ok(room.viewFor(P2).tokens[m])
  room.handle(GM, 'fog:hide', { cells: [[5, 5], [99, 99], 'junk'] })
  assert.equal(room.viewFor(P2).tokens[m], undefined)
  room.handle(GM, 'fog:reset', { revealed: true })
  assert.ok(room.viewFor(P2).tokens[m])

  room.handle(GM, 'fog:reset', {})
  room.handle(GM, 'fog:reveal', { cells: [[3, 2]] })
  room.handle(GM, 'map:set', { cols: 30, rows: 20 })
  assert.equal(getCell(room.fogBits(), 30, 3, 2), 1, 'resizing keeps revealed cells')
  assert.equal(getCell(room.fogBits(), 30, 4, 2), 0)
  assert.throws(() => room.handle(P1, 'fog:reveal', { cells: [[0, 0]] }), /GM/)
})

test('chat cards: attacks, heals and checks carry structured card + dice data', () => {
  const room = setup(() => 0.999)
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid, x: 1, y: 1 })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'ปู', rank: 1, x: 2, y: 1 })

  const atk = room.handle(P1, 'attack', { attackerId: pc.id, targetId: mid })
  assert.equal(atk.card.kind, 'attack')
  assert.equal(atk.card.outcome, 'crit')
  assert.equal(atk.card.roll.nat, 20)
  assert.equal(atk.card.roll.vs, room.state.tokens[mid].ac)
  assert.ok(atk.card.damage.total > 0)
  assert.ok(atk.dice.some(f => f.sides === 20 && f.value === 20 && f.kept))
  assert.ok(atk.text.includes('คริติคอล'), 'plain text is kept for older clients')

  const chk = room.handle(P1, 'check', { characterId: cid, ability: 'dex' })
  assert.equal(chk.card.kind, 'check')
  assert.equal(chk.card.roll.total, 20 + 3)
  assert.equal(chk.dice.length, 1)
  const init = room.handle(P1, 'check', { characterId: cid, ability: 'init' })
  assert.equal(init.card.title, 'Initiative')
  assert.throws(() => room.handle(P2, 'check', { characterId: cid, ability: 'dex' }), /ของตัวเอง/)
  assert.throws(() => room.handle(P1, 'check', { characterId: cid, ability: 'luck' }), /ไม่รู้จัก/)

  const secret = room.handle(P1, 'check', { characterId: cid, ability: 'wis', secret: true })
  assert.ok(!room.viewFor(P2).log.some(e => e.id === secret.id))

  const r = room.handle(P1, 'roll', { expr: '4d6kh3' })
  assert.equal(r.dice.length, 4)
  assert.equal(r.dice.filter(f => f.kept).length, 3)
})

test('dynamic lighting: walls hide monsters from players, doors open them up, fog gets explored', () => {
  const room = setup()
  room.handle(GM, 'map:set', { cols: 12, rows: 6 })
  const { id: cid } = room.handle(P1, 'character:save', { character: hero() })
  const pc = room.handle(P1, 'token:spawnPc', { characterId: cid, x: 1, y: 2 })
  const { ids: [mid] } = room.handle(GM, 'token:spawn', { name: 'โจร', rank: 1, x: 8, y: 2 })
  // a wall at x=6 with a door in the middle (rows 2-3)
  const { ids: [w1, door, w3] } = room.handle(GM, 'wall:add', {
    segments: [{ x1: 6, y1: 0, x2: 6, y2: 2 }, { x1: 6, y1: 2, x2: 6, y2: 4, door: true }, { x1: 6, y1: 4, x2: 6, y2: 6 }]
  })
  assert.ok(w1 && w3)
  assert.ok(room.viewFor(P1).tokens[mid], 'lighting off: walls alone do not hide')

  room.handle(GM, 'lighting:set', { enabled: true })
  assert.equal(room.viewFor(P1).tokens[mid], undefined, 'behind a closed door')
  assert.ok(room.viewFor(GM).tokens[mid])
  assert.ok(room.viewFor(GM).vision, 'GM gets party vision for preview')
  assert.ok(room.viewFor(P1).vision)
  assert.ok(room.concealed(room.state.tokens[mid]), 'logs about it stay GM-only')
  assert.ok(room.viewFor(P1).walls.every(w => w.x1 === 6), 'only walls next to seen cells')

  // walls block player movement, not the GM
  assert.throws(() => room.handle(P1, 'token:move', { id: pc.id, x: 8, y: 2 }), /กำแพง/)
  room.handle(P1, 'token:move', { id: pc.id, x: 5, y: 2 })

  // doors: players need to stand next to it, and it must not be locked
  room.handle(GM, 'wall:update', { id: door, patch: { locked: true } })
  assert.throws(() => room.handle(P1, 'door:toggle', { id: door }), /ล็อก/)
  room.handle(GM, 'wall:update', { id: door, patch: { locked: false } })
  assert.throws(() => room.handle(P2, 'door:toggle', { id: door }), /ติดประตู/)
  assert.throws(() => room.handle(P1, 'door:toggle', { id: w1 }), /ไม่ใช่ประตู/)
  assert.equal(room.handle(P1, 'door:toggle', { id: door }).open, true)
  assert.ok(room.viewFor(P1).tokens[mid], 'door open: the monster is in sight')
  room.handle(P1, 'token:move', { id: pc.id, x: 7, y: 2 })

  // darkness: nothing beyond the PC's own cell without light or darkvision
  room.handle(GM, 'lighting:set', { ambient: 'dark' })
  assert.equal(room.viewFor(P1).tokens[mid], undefined)
  room.handle(GM, 'token:update', { id: mid, patch: { light: 2 } })
  assert.ok(room.viewFor(P1).tokens[mid], 'a monster carrying a torch is visible')
  room.handle(P1, 'token:update', { id: pc.id, patch: { darkvision: 60 } })
  assert.equal(room.state.tokens[pc.id].darkvision, 0, 'only the GM sets vision')

  // fog + lighting: what the party sees becomes explored
  room.handle(GM, 'lighting:set', { ambient: 'light' })
  room.handle(P1, 'door:toggle', { id: door })
  room.handle(GM, 'fog:set', { enabled: true })
  assert.equal(getCell(room.fogBits(), 12, 9, 2), 1)
  assert.equal(getCell(room.fogBits(), 12, 0, 0), 0, 'cells behind the wall stay unexplored')

  assert.throws(() => room.handle(P1, 'wall:add', { x1: 0, y1: 0, x2: 1, y2: 0 }), /GM/)
  assert.throws(() => room.handle(P1, 'lighting:set', { enabled: false }), /GM/)

  const copy = setup()
  copy.importCampaign(JSON.parse(JSON.stringify(room.exportCampaign())))
  assert.equal(copy.state.walls.length, 3)
  assert.equal(copy.state.walls.find(w => w.id === door).door, true)
  assert.equal(copy.state.settings.lighting.enabled, true)
  assert.equal(Object.values(copy.state.tokens).find(t => t.name === 'โจร').light, 2)
})

test('unknown and prototype action names are rejected', () => {
  const room = setup()
  assert.throws(() => room.handle(GM, 'toString'), /ไม่รู้จัก/)
  assert.throws(() => room.handle(GM, '__proto__'), /ไม่รู้จัก/)
})

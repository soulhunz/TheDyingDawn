import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.js'
import { createGameServer } from '../server/gameServer.js'
import { io as connect } from 'socket.io-client'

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
    const ja = await a.timeout(3000).emitWithAck('join', { playerId: GM, name: 'GM', wantGm: true })
    const jb = await b.timeout(3000).emitWithAck('join', { playerId: P1, name: 'เรน' })
    assert.equal(ja.ok, true)
    assert.equal(ja.state.isGm, true)
    assert.equal(jb.state.isGm, false)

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

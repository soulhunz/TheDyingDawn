import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as connect } from 'socket.io-client'
import { Room } from '../server/room.js'
import { createAutosaver, readSave, archiveSave, saveSummary } from '../server/persistence.js'
import { createGameServer } from '../server/gameServer.js'

const GM = 'gm-player-0001'
const P1 = 'player-one-0001'
const tmp = () => mkdtemp(join(tmpdir(), 'dawn-save-'))
const wait = ms => new Promise(r => setTimeout(r, ms))

function midCombatRoom () {
  const room = new Room({ name: 'แคมเปญทดสอบ' })
  room.join(GM, 'GM', { wantGm: true })
  room.join(P1, 'เรน')
  const { id: cid } = room.handle(P1, 'character:save', { character: { name: 'เรน', source: 'SRC-TEC' } })
  room.handle(P1, 'token:spawnPc', { characterId: cid, x: 3, y: 4 })
  room.handle(GM, 'token:spawn', { name: 'ปู', rank: 1, count: 2, hidden: true })
  room.handle(GM, 'combat:start')
  room.handle(GM, 'combat:next')
  room.handle(P1, 'chat', { text: 'จำข้อความนี้ไว้' })
  return room
}

test('snapshot/restore resumes exactly: tokens ids, combat turn, players, GM, log, hidden', () => {
  const a = midCombatRoom()
  const saved = JSON.parse(JSON.stringify(a.snapshot()))
  const b = new Room()
  b.loadSnapshot(saved.state, { full: true })

  assert.deepEqual(Object.keys(b.state.tokens).sort(), Object.keys(a.state.tokens).sort())
  assert.deepEqual(b.state.combat, a.state.combat)
  assert.equal(b.state.gmId, GM)
  assert.equal(b.state.players[P1].name, 'เรน')
  assert.equal(b.state.players[P1].connected, false, 'everyone starts disconnected after restore')
  assert.ok(b.state.log.some(e => e.text === 'จำข้อความนี้ไว้'))
  assert.equal(Object.values(b.state.tokens).filter(t => t.hidden).length, 2)
  const pc = Object.values(b.state.tokens).find(t => t.kind === 'pc')
  assert.deepEqual([pc.x, pc.y, pc.ownerId], [3, 4, P1])

  // the game keeps going after restore
  b.join(P1, 'เรน')
  b.handle(GM, 'combat:next')
  assert.ok(b.state.combat.turn !== a.state.combat.turn || b.state.combat.round > a.state.combat.round)
})

test('restore sanitizes a tampered save', () => {
  const b = new Room()
  b.loadSnapshot({
    name: 'x',
    characters: { c1: { id: 'c1', name: 'a', level: 999 } },
    tokens: { bad: { id: 'evil id <script>', name: 'z', maxHp: 5, hp: 999, ac: 99, kind: 'god', characterId: 'nope' } },
    players: { short: { id: 'short' } },
    gmId: 'short',
    combat: { active: true, round: 3, turn: 50, order: [{ tokenId: 'missing', init: 5 }] },
    log: [{ type: 'chat', text: 'x'.repeat(10000) }, null, 'junk']
  }, { full: true })
  const t = Object.values(b.state.tokens)[0]
  assert.notEqual(t.id, 'evil id <script>')
  assert.equal(t.hp, 5)
  assert.equal(t.ac, 40)
  assert.equal(t.kind, 'monster')
  assert.equal(t.characterId, null)
  assert.equal(b.state.characters.c1.level, 20)
  assert.equal(b.state.gmId, null)
  assert.equal(b.state.combat.active, false, 'combat dropped when its tokens are gone')
  assert.equal(b.state.log.length, 1)
  assert.equal(b.state.log[0].text.length, 3000)
})

test('autosaver coalesces bursts and writes atomically', async () => {
  const dir = await tmp()
  const file = join(dir, 'autosave.json')
  let counter = 0
  let writes = 0
  const saver = createAutosaver(file, () => ({ version: 1, kind: 'autosave', savedAt: new Date().toISOString(), state: { counter } }), {
    delayMs: 50, onSaved: () => { writes++ }
  })
  for (let i = 0; i < 20; i++) { counter = i; saver.schedule() }
  await wait(150)
  assert.equal(writes, 1, '20 rapid changes -> one write')
  assert.equal((await readSave(file)).state.counter, 19, 'latest state saved')
  assert.ok(!(await readdir(dir)).some(f => f.endsWith('.tmp')), 'no temp file left behind')

  counter = 99
  saver.schedule()
  await saver.flush()
  assert.equal(JSON.parse(await readFile(file, 'utf8')).state.counter, 99, 'flush writes immediately')
  counter = 100
  saver.schedule()
  saver.flushSync()
  assert.equal((await readSave(file)).state.counter, 100)
  await rm(dir, { recursive: true, force: true })
})

test('archive keeps the newest 5 backups; corrupt saves are reported', async () => {
  const dir = await tmp()
  const file = join(dir, 'autosave.json')
  for (let i = 0; i < 7; i++) {
    await writeFile(file, JSON.stringify({ version: 1, kind: 'autosave', savedAt: 'x', state: {} }))
    await archiveSave(file)
    await wait(5)
  }
  const files = await readdir(dir)
  assert.equal(files.filter(f => f.startsWith('autosave-')).length, 5)
  assert.ok(!files.includes('autosave.json'))
  await writeFile(file, '{ broken json')
  assert.equal((await saveSummary(file)).corrupt, true)
  assert.equal(await saveSummary(join(dir, 'missing.json')), null)
  await rm(dir, { recursive: true, force: true })
})

test('server: every action is saved; restart resumes; resume=false starts fresh with a backup', async () => {
  const dir = await tmp()
  const savePath = join(dir, 'autosave.json')
  const url = 'http://127.0.0.1:39994'

  const s1 = createGameServer({ port: 39994, savePath, log: () => {} })
  await s1.start()
  const c = connect(url, { transports: ['websocket'], forceNew: true })
  await c.timeout(3000).emitWithAck('join', { playerId: GM, name: 'GM', wantGm: true })
  await c.timeout(3000).emitWithAck('action', { type: 'token:spawn', payload: { name: 'ปู', rank: 1 } })
  await c.timeout(3000).emitWithAck('action', { type: 'chat', payload: { text: 'ก่อนเครื่องดับ' } })
  await wait(500) // autosave delay, no explicit save by anyone
  const onDisk = await readSave(savePath)
  assert.ok(onDisk.state.log.some(e => e.text === 'ก่อนเครื่องดับ'), 'last action is on disk without pressing save')
  c.close()
  await s1.stop()

  const s2 = createGameServer({ port: 39994, savePath, log: () => {} })
  const r2 = await s2.start()
  assert.equal(r2.resumed, true)
  assert.equal(Object.keys(s2.room.state.tokens).length, 1)
  assert.equal(s2.room.state.gmId, GM)
  await s2.stop()

  const s3 = createGameServer({ port: 39994, savePath, resume: false, log: () => {} })
  const r3 = await s3.start()
  assert.equal(r3.resumed, false)
  assert.equal(Object.keys(s3.room.state.tokens).length, 0)
  await s3.stop()
  assert.ok((await readdir(dir)).some(f => /^autosave-.+\.json$/.test(f)), 'old game kept as backup')
  await rm(dir, { recursive: true, force: true })
})

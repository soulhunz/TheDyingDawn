import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as connect } from 'socket.io-client'
import { Room } from '../server/room.js'
import { createAutosaver, readSave, archiveSave, saveSummary, listSlots, writeSlot, readSlot, deleteSlot, slotFileName } from '../server/persistence.js'
import { createGameServer } from '../server/gameServer.js'
import { migrate, SAVE_VERSION } from '../server/migrations.js'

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

// a save written by the v1 app (before fog/settings/encounters existed)
const V1_AUTOSAVE = {
  version: 1,
  kind: 'autosave',
  savedAt: '2026-01-01T00:00:00.000Z',
  state: {
    name: 'เซฟเก่า',
    gmId: GM,
    players: { [GM]: { id: GM, name: 'GM' } },
    characters: { c1: { id: 'c1', name: 'เรน', source: 'SRC-TEC', ownerId: P1 } },
    tokens: { t1: { id: 't1', kind: 'monster', name: 'ปู', maxHp: 12, hp: 7, ac: 12, x: 3, y: 3 } },
    map: { cols: 20, rows: 14, theme: 'city' },
    scene: { title: 'ท่าเรือ' },
    combat: { active: false, round: 0, turn: 0, order: [] },
    log: []
  }
}

test('migration: v1 saves are upgraded and load with defaults; newer versions are refused', async () => {
  const up = migrate(V1_AUTOSAVE)
  assert.equal(up.version, SAVE_VERSION)
  assert.equal(V1_AUTOSAVE.version, 1, 'input not mutated')
  assert.equal(up.state.tokens.t1.size, 1)
  assert.deepEqual(up.state.characters.c1.inventory, [])

  const dir = await tmp()
  const file = join(dir, 'autosave.json')
  await writeFile(file, JSON.stringify(V1_AUTOSAVE))
  const data = await readSave(file)
  const room = new Room()
  room.loadSnapshot(data.state, { full: true })
  assert.equal(room.state.tokens.t1.hp, 7)
  assert.equal(room.state.fog.enabled, false)
  assert.deepEqual(room.state.settings, { enforceTurnMove: false, speed: 6, lighting: { enabled: false, ambient: 'light', shared: true } })
  assert.deepEqual(room.state.walls, [])
  assert.deepEqual(room.state.encounters, [])
  assert.equal(room.state.gmId, GM)

  assert.throws(() => migrate({ ...V1_AUTOSAVE, version: SAVE_VERSION + 1 }), /ใหม่กว่า/)
  assert.throws(() => migrate({ kind: 'autosave' }), /ไม่ถูกต้อง/)
  await rm(dir, { recursive: true, force: true })
})

test('campaign v2: fog, settings, GM notes, encounters and token options survive export/import', () => {
  const a = midCombatRoom()
  a.handle(GM, 'fog:set', { enabled: true })
  a.handle(GM, 'fog:reveal', { cells: [[1, 1], [2, 1]] })
  a.handle(GM, 'settings:set', { enforceTurnMove: true, speed: 4 })
  a.handle(GM, 'gm:notes', { text: 'บอสซ่อนใต้ท่าเรือ' })
  a.handle(GM, 'encounter:save', { name: 'ฝูงปู' })
  const crab = Object.values(a.state.tokens).find(t => t.kind === 'monster')
  a.handle(GM, 'token:update', { id: crab.id, patch: { size: 2, locked: true, gmNotes: 'กลัวไฟ' } })

  const file = JSON.parse(JSON.stringify(a.handle(GM, 'room:export')))
  assert.equal(file.version, SAVE_VERSION)
  assert.ok(!file.log.some(e => e.visibleTo), 'private log entries are left out by default')
  const withPrivate = a.handle(GM, 'room:export', { includePrivateLog: true })
  assert.ok(withPrivate.log.some(e => e.visibleTo))

  const b = new Room()
  b.join(GM, 'GM', { wantGm: true })
  b.handle(GM, 'room:import', { data: file })
  assert.deepEqual(b.state.fog, a.state.fog)
  assert.deepEqual(b.state.settings, { enforceTurnMove: true, speed: 4, lighting: { enabled: false, ambient: 'light', shared: true } })
  assert.equal(b.state.gmNotes, 'บอสซ่อนใต้ท่าเรือ')
  assert.equal(b.state.encounters[0].name, 'ฝูงปู')
  const crab2 = b.state.tokens[crab.id]
  assert.deepEqual([crab2.size, crab2.locked, crab2.gmNotes], [2, true, 'กลัวไฟ'])

  b.handle(GM, 'room:import', { data: V1_AUTOSAVE })
  assert.equal(b.state.tokens.t1.name, 'ปู', 'an old autosave file can be imported as a campaign')
})

test('save slots: write, list, read back (migrated), delete; unsafe names are refused', async () => {
  const dir = await tmp()
  const room = midCombatRoom()
  const { file } = await writeSlot(dir, 'บทที่ 1: ท่าเรือ', room.exportCampaign())
  assert.equal(file, slotFileName('บทที่ 1: ท่าเรือ'))
  await writeSlot(dir, 'old', { ...V1_AUTOSAVE.state, version: 1 })
  const list = await listSlots(dir)
  assert.deepEqual(list.map(s => s.name).sort(), ['old', 'บทที่ 1: ท่าเรือ'].sort())
  const back = await readSlot(dir, file)
  assert.equal(back.version, SAVE_VERSION)
  assert.equal(Object.keys(back.tokens).length, 3)
  const old = await readSlot(dir, slotFileName('old'))
  assert.equal(old.version, SAVE_VERSION)

  await assert.rejects(() => readSlot(dir, '../autosave.json'), /ไม่ถูกต้อง/)
  await assert.rejects(() => deleteSlot(dir, '..\\x.json'), /ไม่ถูกต้อง/)
  await deleteSlot(dir, file)
  assert.equal((await listSlots(dir)).length, 1)
  assert.deepEqual(await listSlots(join(dir, 'missing')), [])
  await rm(dir, { recursive: true, force: true })
})

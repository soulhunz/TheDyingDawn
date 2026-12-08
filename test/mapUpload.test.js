import { test } from 'node:test'
import assert from 'node:assert/strict'
import { io as connect } from 'socket.io-client'
import { Room } from '../server/room.js'
import { createGameServer } from '../server/gameServer.js'
import { customArtworkSize } from '../src/game/terrain.js'

const GM = 'gm-player-0001'
const P1 = 'player-one-0001'
// 1×1 PNG: the grid comes from the declared width/height and cell size, not the bytes
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const upload = (over = {}) => ({ mime: 'image/png', data: PNG, width: 240, height: 140, cellPixels: 10, ...over })

function setup () {
  const room = new Room({ name: 'ทดสอบ' })
  room.join(GM, 'GM', { wantGm: true })
  room.join(P1, 'เรน')
  return room
}

test('grid size from image size and pixels per cell', () => {
  assert.deepEqual(customArtworkSize(240, 140, 10), { width: 240, height: 140, cellPixels: 10, cols: 24, rows: 14 })
  assert.equal(customArtworkSize(960, 560, 40).cols, 24)
  assert.equal(customArtworkSize(1920, 1080, 10), null, 'over 120 × 100 cells')
  assert.equal(customArtworkSize(50, 50, 10), null, 'under 6 cells')
  assert.equal(customArtworkSize(240, 140, 2), null, 'cell size too small')
})

test('GM uploads a map: grid set, image kept out of every broadcast, survives export and autosave', () => {
  const room = setup()
  assert.throws(() => room.handle(P1, 'map:upload', upload()), /GM/)
  assert.throws(() => room.handle(GM, 'map:upload', upload({ mime: 'image/webp' })), /ไฟล์ภาพไม่ถูกต้อง/, 'bytes must match the type')
  assert.throws(() => room.handle(GM, 'map:upload', upload({ data: 'not base64!' })), /ไฟล์ภาพไม่ถูกต้อง/)
  assert.throws(() => room.handle(GM, 'map:upload', upload({ width: 5000 })), /ขนาดภาพ/)

  room.handle(GM, 'map:upload', upload())
  const { map } = room.state
  assert.equal(map.artwork, 'custom')
  assert.deepEqual([map.cols, map.rows], [24, 14])
  assert.match(map.custom.id, /^[0-9a-f]{16}$/)
  assert.equal(room.state.mapImage.id, map.custom.id)
  for (const pid of [GM, P1]) {
    const view = room.viewFor(pid)
    assert.equal(view.mapImage, undefined, 'image bytes are never broadcast')
    assert.equal(view.map.custom.id, map.custom.id)
  }

  // play area still works on uploaded maps
  room.handle(GM, 'map:play-area', { cols: 10, rows: 8, originX: 12, originY: 5 })
  assert.equal(room.state.map.originX, 12)

  const restored = new Room()
  restored.importCampaign(JSON.parse(JSON.stringify(room.exportCampaign())))
  assert.deepEqual(restored.state.map, room.state.map)
  assert.equal(restored.state.mapImage.data, PNG)

  const resumed = new Room()
  resumed.loadSnapshot(JSON.parse(JSON.stringify(room.snapshot())).state, { full: true })
  assert.equal(resumed.state.mapImage.id, map.custom.id)

  // a preset replaces the upload and frees the image
  room.handle(GM, 'terrain:preset', { preset: 'worldTree' })
  assert.equal(room.state.mapImage, null)
  assert.equal(room.state.map.custom, undefined)
})

test('tampered save: bad image bytes drop the uploaded map instead of loading it', () => {
  const room = setup()
  room.handle(GM, 'map:upload', upload())
  const campaign = JSON.parse(JSON.stringify(room.exportCampaign()))
  campaign.mapImage.data = Buffer.from('<script>alert(1)</script>').toString('base64')
  const restored = new Room()
  restored.importCampaign(campaign)
  assert.equal(restored.state.map.artwork, null)
  assert.equal(restored.state.mapImage, null)
})

test('server: joined players fetch the image once by id; strangers cannot', async () => {
  const server = createGameServer({ port: 39995, log: () => {} })
  await server.start()
  const url = 'http://127.0.0.1:39995'
  const gm = connect(url, { transports: ['websocket'], forceNew: true })
  const stranger = connect(url, { transports: ['websocket'], forceNew: true })
  try {
    await gm.timeout(3000).emitWithAck('join', { playerId: GM, name: 'GM', wantGm: true })
    const states = []
    gm.on('state', s => states.push(s))
    const res = await gm.timeout(3000).emitWithAck('action', { type: 'map:upload', payload: upload() })
    assert.equal(res.ok, true)
    await new Promise(r => setTimeout(r, 100))
    const id = states.at(-1).map.custom.id
    assert.ok(states.every(s => !('mapImage' in s)))

    const img = await gm.timeout(3000).emitWithAck('map-image', id)
    assert.deepEqual([img.ok, img.mime, img.data], [true, 'image/png', PNG])
    assert.equal((await gm.timeout(3000).emitWithAck('map-image', 'other')).ok, false)
    assert.equal((await stranger.timeout(3000).emitWithAck('map-image', id)).ok, false, 'must join (and pass the password) first')
  } finally {
    gm.close()
    stranger.close()
    await server.stop()
  }
})

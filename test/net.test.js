import { test } from 'node:test'
import assert from 'node:assert/strict'
import { io as connect } from 'socket.io-client'
import { normalizeRoomAddress, tunnelCodeToUrl } from '../src/game/net.js'
import { createGameServer } from '../server/gameServer.js'
import { assetFor } from '../server/tunnel.js'

test('room address: codes, URLs and IPs', () => {
  assert.equal(normalizeRoomAddress('brave-river-sky-moon'), 'https://brave-river-sky-moon.trycloudflare.com')
  assert.equal(normalizeRoomAddress(' https://Brave-River-Sky-Moon.trycloudflare.com/ '), 'https://brave-river-sky-moon.trycloudflare.com')
  assert.equal(normalizeRoomAddress('192.168.1.20'), 'http://192.168.1.20:3999')
  assert.equal(normalizeRoomAddress('192.168.1.20:4000'), 'http://192.168.1.20:4000')
  assert.equal(normalizeRoomAddress('localhost:3999'), 'http://localhost:3999')
  assert.equal(normalizeRoomAddress('my-pc.local:3999'), 'http://my-pc.local:3999')
  assert.equal(tunnelCodeToUrl('localhost'), null)
  assert.equal(tunnelCodeToUrl('abc-def'), null, 'needs 3+ words to look like a tunnel code')
  assert.throws(() => normalizeRoomAddress(''), /กรอก/)
})

test('tunnel: has a pinned binary for this platform', () => {
  const a = assetFor('win32', 'x64')
  assert.match(a.file, /windows-amd64\.exe$/)
  assert.match(a.sha256, /^[0-9a-f]{64}$/)
  assert.throws(() => assetFor('sunos', 'sparc'), /ยังไม่รองรับ/)
})

test('room password is enforced on join', async () => {
  const server = createGameServer({ port: 39992, password: 'ลับ123', log: () => {} })
  await server.start()
  const s = connect('http://127.0.0.1:39992', { transports: ['websocket'], forceNew: true })
  try {
    const wrong = await s.timeout(3000).emitWithAck('join', { playerId: 'pw-player-0001', name: 'a', password: 'ผิด' })
    assert.equal(wrong.ok, false)
    assert.match(wrong.error, /รหัสผ่าน/)
    const right = await s.timeout(3000).emitWithAck('join', { playerId: 'pw-player-0001', name: 'a', password: 'ลับ123' })
    assert.equal(right.ok, true)
  } finally {
    s.close()
    await server.stop()
  }
})

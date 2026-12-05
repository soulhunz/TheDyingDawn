// Run a game room without Electron:
//   npm run server [-- --port 3999 --name "ชื่อห้อง" --password xxx --save saves/autosave.json --fresh]
// The room is autosaved after every action and resumed on the next start (unless --fresh).
import { parseArgs } from 'node:util'
import { createGameServer, DEFAULT_PORT } from './gameServer.js'

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: String(process.env.PORT ?? DEFAULT_PORT) },
    name: { type: 'string', default: 'โต๊ะแห่งรุ่งอรุณ' },
    password: { type: 'string', default: '' },
    save: { type: 'string', default: 'saves/autosave.json' },
    fresh: { type: 'boolean', default: false }
  }
})

const server = createGameServer({
  port: Number(values.port),
  roomName: values.name,
  password: values.password,
  savePath: values.save || null,
  resume: !values.fresh
})
const { port, addresses, resumed, warning } = await server.start()
if (values.save) console.log(resumed ? `เล่นต่อจากเซฟ: ${values.save}` : `เริ่มเกมใหม่ บันทึกอัตโนมัติที่: ${values.save}`)
if (warning) console.warn(warning)
console.log('ให้เพื่อนเชื่อมต่อด้วยที่อยู่:')
console.log(`  http://localhost:${port}`)
for (const a of addresses) console.log(`  http://${a.address}:${port}   (${a.name})`)

const shutdown = async () => { await server.stop(); process.exit(0) }
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

// Downloads the Novel Master sheet into src/data/snapshot.json
// (bundled with the app so it works offline). Run: npm run sync-data
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { fetchAllSheets } from '../src/game/sheet.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'src', 'data', 'snapshot.json')

const snapshot = await fetchAllSheets()
await mkdir(dirname(out), { recursive: true })
await writeFile(out, JSON.stringify(snapshot, null, 1) + '\n', 'utf8')

for (const [key, rows] of Object.entries(snapshot.data)) console.log(`${key.padEnd(14)} ${rows.length}`)
console.log(`saved -> ${out}`)

// Host-side autosave: the room is written to disk after every action.
// - Bursts of actions (e.g. dragging a token) are coalesced into one write per `delayMs`.
// - Writes are atomic (write temp file, then rename), so a crash or power loss mid-write
//   never corrupts the save; you get either the previous or the new version.
import { readFile, writeFile, rename, rm, readdir, mkdir, stat } from 'node:fs/promises'
import { writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'
import { migrate } from './migrations.js'

const BACKUPS_TO_KEEP = 5
const MAX_SLOTS = 50
const SLOT_FILE_RE = /^[\p{L}\p{N}_-]{1,60}\.json$/u

async function renameWithRetry (from, to) {
  // Windows can briefly lock files (antivirus/indexer): retry a few times
  for (let i = 0; ; i++) {
    try {
      return await rename(from, to)
    } catch (err) {
      if (i >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err
      await new Promise(r => setTimeout(r, 50 * (i + 1)))
    }
  }
}

/**
 * @param {string} filePath
 * @param {() => object} getSnapshot returns the object to save
 * @param {{delayMs?:number, log?:(m:string)=>void, onSaved?:(info:{savedAt:string, rev:number})=>void}} opts
 */
export function createAutosaver (filePath, getSnapshot, { delayMs = 300, log = console.error, onSaved } = {}) {
  let timer = null
  let dirty = false
  let writing = Promise.resolve()
  let rev = 0
  let lastSavedAt = null
  const tmpPath = `${filePath}.tmp`

  async function writeNow () {
    if (!dirty) return
    dirty = false
    rev += 1
    const myRev = rev
    const json = JSON.stringify({ ...getSnapshot(), rev: myRev })
    try {
      await mkdir(dirname(filePath), { recursive: true })
      await writeFile(tmpPath, json, 'utf8')
      await renameWithRetry(tmpPath, filePath)
      lastSavedAt = new Date().toISOString()
      onSaved?.({ savedAt: lastSavedAt, rev: myRev })
    } catch (err) {
      dirty = true // try again with the next change / flush
      log(`[autosave] ${err.message}`)
    }
  }

  function flush () {
    if (timer) { clearTimeout(timer); timer = null }
    writing = writing.then(writeNow)
    return writing
  }

  return {
    /** call after every state change */
    schedule () {
      dirty = true
      if (!timer) timer = setTimeout(() => { timer = null; void flush() }, delayMs)
    },
    flush,
    /** for app shutdown, where async work may not finish */
    flushSync () {
      if (timer) { clearTimeout(timer); timer = null }
      if (!dirty) return
      dirty = false
      rev += 1
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(tmpPath, JSON.stringify({ ...getSnapshot(), rev }), 'utf8')
      renameSync(tmpPath, filePath)
      lastSavedAt = new Date().toISOString()
    },
    get lastSavedAt () { return lastSavedAt },
    get pending () { return dirty || Boolean(timer) }
  }
}

/** Read a save file. Returns null if missing; throws if unreadable/corrupt. */
export async function readSave (filePath) {
  let text
  try {
    text = await readFile(filePath, 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
  const raw = JSON.parse(text)
  if (raw?.kind !== 'autosave' || !raw.state || typeof raw.state !== 'object') throw new Error('ไฟล์เซฟอัตโนมัติไม่ถูกต้อง')
  return migrate(raw)
}

/** Short summary for the "continue?" prompt. */
export async function saveSummary (filePath) {
  try {
    const data = await readSave(filePath)
    if (!data) return null
    const s = data.state
    return {
      name: s.name,
      savedAt: data.savedAt,
      characters: Object.keys(s.characters ?? {}).length,
      tokens: Object.keys(s.tokens ?? {}).length,
      players: Object.values(s.players ?? {}).map(p => p.name).slice(0, 8),
      inCombat: Boolean(s.combat?.active),
      round: s.combat?.round ?? 0,
      scene: s.scene?.title ?? ''
    }
  } catch (err) {
    return { corrupt: true, error: err.message }
  }
}

/** Move the current save aside as a timestamped backup (used when starting a new game). Keeps the newest few. */
export async function archiveSave (filePath) {
  try {
    await stat(filePath)
  } catch {
    return null
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const base = basename(filePath, '.json')
  const target = join(dirname(filePath), `${base}-${stamp}.json`)
  await renameWithRetry(filePath, target)

  const dir = dirname(filePath)
  const backups = (await readdir(dir)).filter(f => f.startsWith(`${base}-`) && f.endsWith('.json')).sort()
  for (const old of backups.slice(0, Math.max(0, backups.length - BACKUPS_TO_KEEP))) {
    await rm(join(dir, old), { force: true })
  }
  return target
}

// ---------- named save slots (campaign exports kept by the host) ----------

/** Safe file name for a slot: letters/digits (any script), "_" and "-" only. */
export function slotFileName (name) {
  const slug = String(name ?? '').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 55)
  return `${slug || 'slot'}.json`
}

function slotPath (dir, file) {
  if (!SLOT_FILE_RE.test(String(file))) throw new Error('ชื่อช่องเซฟไม่ถูกต้อง')
  return join(dir, file)
}

export async function listSlots (dir) {
  let files
  try {
    files = (await readdir(dir)).filter(f => SLOT_FILE_RE.test(f))
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }
  const out = []
  for (const file of files.slice(0, MAX_SLOTS)) {
    try {
      const data = JSON.parse(await readFile(join(dir, file), 'utf8'))
      out.push({
        file,
        name: String(data.slotName ?? file.replace(/\.json$/, '')),
        savedAt: data.savedAt ?? null,
        version: data.version ?? null,
        characters: Object.keys(data.characters ?? {}).length,
        tokens: Object.keys(data.tokens ?? {}).length,
        scene: data.scene?.title ?? ''
      })
    } catch {
      out.push({ file, name: file.replace(/\.json$/, ''), corrupt: true })
    }
  }
  return out.sort((a, b) => String(b.savedAt ?? '').localeCompare(String(a.savedAt ?? '')))
}

/** Write a campaign export into a named slot (atomic). Overwrites a slot with the same name. */
export async function writeSlot (dir, name, campaign) {
  const file = slotFileName(name)
  const existing = await listSlots(dir)
  if (existing.length >= MAX_SLOTS && !existing.some(s => s.file === file)) throw new Error(`ช่องเซฟเต็ม (สูงสุด ${MAX_SLOTS})`)
  const target = slotPath(dir, file)
  await mkdir(dir, { recursive: true })
  const savedAt = new Date().toISOString()
  await writeFile(`${target}.tmp`, JSON.stringify({ ...campaign, slotName: String(name ?? '').trim().slice(0, 60) || file, savedAt }), 'utf8')
  await renameWithRetry(`${target}.tmp`, target)
  return { file, savedAt }
}

/** Read and migrate a slot. Throws (Thai message) if missing or unusable. */
export async function readSlot (dir, file) {
  let text
  try {
    text = await readFile(slotPath(dir, file), 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error('ไม่พบช่องเซฟนี้')
    throw err
  }
  return migrate(JSON.parse(text))
}

export async function deleteSlot (dir, file) {
  await rm(slotPath(dir, file), { force: true })
}

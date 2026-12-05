// Host-side autosave: the room is written to disk after every action.
// - Bursts of actions (e.g. dragging a token) are coalesced into one write per `delayMs`.
// - Writes are atomic (write temp file, then rename), so a crash or power loss mid-write
//   never corrupts the save; you get either the previous or the new version.
import { readFile, writeFile, rename, rm, readdir, mkdir, stat } from 'node:fs/promises'
import { writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'

const BACKUPS_TO_KEEP = 5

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
  const data = JSON.parse(text)
  if (data?.version !== 1 || data.kind !== 'autosave' || typeof data.state !== 'object') throw new Error('ไฟล์เซฟอัตโนมัติไม่ถูกต้อง')
  return data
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

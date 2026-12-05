// Reads the Novel Master Google Sheet (public, via the gviz CSV endpoint)
// and normalizes each tab into plain objects. Works in Node and the browser.
import Papa from 'papaparse'

export const SHEET_ID = '1SiHV74oIhp6KxzfaAFOEQ0xJg2whoYn-vWQVx-LAB5E'

export const sheetCsvUrl = (sheet, id = SHEET_ID) =>
  `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`

// column index -> field name, per tab. The first row of each tab is the header.
const SCHEMAS = {
  races: {
    sheet: 'Races',
    idPattern: /^RAC\d+/,
    fields: ['id', 'name', 'traits', 'subraces', 'weaknesses', 'lore']
  },
  skills: {
    sheet: 'Skills',
    idPattern: /^[A-Z]{3}-\d+/,
    fields: ['id', 'name', 'category', 'source', 'tier', 'requirement', 'effect', 'cost']
  },
  monsters: {
    sheet: 'Monsters',
    idPattern: /^MON-\d+/,
    fields: ['id', 'name', 'category', 'rank', 'intelligence', 'habitat', 'abilities', 'drops']
  },
  characters: {
    sheet: 'Characters',
    idPattern: /^[A-Z0-9]+-[A-Z0-9]+/,
    fields: ['id', 'name', 'origin', 'role', 'raceInfo', 'visual', 'trait', 'flaw', 'secret',
      'abilities', 'limitation', 'shortGoal', 'longGoal', 'backstory']
  },
  factions: {
    sheet: 'Factions',
    idPattern: /^FAC\d+/,
    fields: ['id', 'name', 'alignment', 'goals', 'dark', 'leader', 'races', 'intro']
  },
  islands: {
    sheet: 'Islands_World',
    idPattern: /^[A-Z]{3}\d+/,
    fields: ['id', 'name', 'theme', 'power', 'factions', 'conflict', 'notes']
  },
  powerSources: {
    sheet: 'Power_System',
    idPattern: /^SRC-[A-Z]+/,
    fields: ['id', 'name', 'races', 'strengths']
  }
}

export const DATASETS = Object.keys(SCHEMAS)

export function parseCsv (text) {
  return Papa.parse(text, { skipEmptyLines: true }).data
}

/** Turn CSV rows into objects, keeping only rows whose first cell looks like an ID. */
export function normalizeRows (key, rows) {
  const schema = SCHEMAS[key]
  return rows
    .filter(r => schema.idPattern.test(String(r[0] ?? '').trim()))
    .map(r => {
      const obj = {}
      schema.fields.forEach((f, i) => { obj[f] = String(r[i] ?? '').trim() })
      return obj
    })
}

/**
 * Fetch every dataset from the sheet.
 * @param {typeof fetch} fetchImpl
 * @returns {Promise<{fetchedAt:string, data:Record<string, object[]>}>}
 */
export async function fetchAllSheets (fetchImpl = globalThis.fetch, sheetId = SHEET_ID) {
  const entries = await Promise.all(DATASETS.map(async key => {
    const res = await fetchImpl(sheetCsvUrl(SCHEMAS[key].sheet, sheetId))
    if (!res.ok) throw new Error(`โหลดชีต ${SCHEMAS[key].sheet} ไม่สำเร็จ (HTTP ${res.status})`)
    const text = await res.text()
    if (/^\s*</.test(text)) throw new Error(`ชีต ${SCHEMAS[key].sheet} ไม่ได้เปิดเป็นสาธารณะ`)
    return [key, normalizeRows(key, parseCsv(text))]
  }))
  return { fetchedAt: new Date().toISOString(), data: Object.fromEntries(entries) }
}

/** "ประกายเพลิง (Ember Spark)" -> { th: 'ประกายเพลิง', en: 'Ember Spark' } */
export function splitName (name) {
  const m = /^(.*?)\s*\(([^()]*)\)\s*(.*)$/.exec(String(name ?? ''))
  if (!m) return { th: String(name ?? ''), en: '' }
  return { th: (m[1] + (m[3] ? ' ' + m[3] : '')).trim(), en: m[2].trim() }
}

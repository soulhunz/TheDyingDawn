// Versioned save schema. Every save/export carries `version`; older files are upgraded step by step
// before Room.loadSnapshot sanitizes them. Add a step here whenever the saved shape changes.
//
// v1: characters, tokens, map, scene, combat, players, log
// v2: + fog of war, table settings, GM notes, saved encounters, token size/locked/gmNotes, character inventory
// v3: + walls/doors, dynamic lighting settings, token sight/darkvision/light, chat card + dice data in log

export const SAVE_VERSION = 3

const STEPS = {
  1 (data) {
    const body = data.kind === 'autosave' ? data.state : data
    if (body && typeof body === 'object') {
      body.fog ??= { enabled: false, revealed: '' }
      body.settings ??= {}
      body.gmNotes ??= ''
      body.encounters ??= []
      for (const t of Object.values(body.tokens ?? {})) {
        if (t && typeof t === 'object') Object.assign(t, { size: t.size ?? 1, locked: t.locked ?? false, gmNotes: t.gmNotes ?? '' })
      }
      for (const c of Object.values(body.characters ?? {})) {
        if (c && typeof c === 'object') c.inventory ??= []
      }
    }
    return { ...data, version: 2 }
  },

  2 (data) {
    const body = data.kind === 'autosave' ? data.state : data
    if (body && typeof body === 'object') {
      body.walls ??= []
      if (body.settings && typeof body.settings === 'object') body.settings.lighting ??= { enabled: false, ambient: 'light', shared: true }
      for (const t of Object.values(body.tokens ?? {})) {
        if (t && typeof t === 'object') Object.assign(t, { sight: t.sight ?? 0, darkvision: t.darkvision ?? 0, light: t.light ?? 0 })
      }
    }
    return { ...data, version: 3 }
  }
}

/** Upgrade an autosave, save slot or campaign export to SAVE_VERSION. Throws (Thai message) if unusable. */
export function migrate (data) {
  if (!data || typeof data !== 'object') throw new Error('ไฟล์เซฟไม่ถูกต้อง')
  let version = Number(data.version)
  if (!Number.isInteger(version) || version < 1) throw new Error('ไฟล์เซฟไม่ถูกต้อง (ไม่มีเวอร์ชัน)')
  if (version > SAVE_VERSION) throw new Error(`ไฟล์เซฟไม่ถูกต้องสำหรับแอปนี้ (เวอร์ชัน ${version} ใหม่กว่า) กรุณาอัปเดตแอป`)
  let out = structuredClone(data)
  while (version < SAVE_VERSION) {
    out = STEPS[version](out)
    version = out.version
  }
  return out
}

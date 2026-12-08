// Small helpers shared by the room and its action modules.

export class GameError extends Error {}

export const fail = msg => { throw new GameError(msg) }

export const str = (v, max) => String(v ?? '').trim().slice(0, max)

let seq = 0
export const uid = prefix => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

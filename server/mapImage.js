// GM-uploaded map image. The bytes live in room.state.mapImage (kept in saves and campaign files)
// but are never part of the per-action state broadcast: clients fetch them once by id.
import { createHash } from 'node:crypto'
import { UPLOAD_LIMITS } from '../src/game/terrain.js'
import { fail } from './util.js'

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

function sniff (buf) {
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** Validate an upload; returns { id, mime, data } or null. */
export function parseMapImage (mime, data) {
  if (!UPLOAD_LIMITS.types.includes(mime) || typeof data !== 'string') return null
  if (data.length > Math.ceil(UPLOAD_LIMITS.maxBytes / 3) * 4 || !BASE64.test(data)) return null
  const buf = Buffer.from(data, 'base64')
  if (sniff(buf) !== mime) return null
  const id = createHash('sha256').update(buf).digest('hex').slice(0, 16)
  return { id, mime, data }
}

export function buildMapImage (mime, data) {
  return parseMapImage(mime, data) ?? fail('ไฟล์ภาพไม่ถูกต้อง (รองรับ PNG, JPG, WebP ไม่เกิน 3 MB)')
}

/** For loading saves: a stored image, re-validated (the id is recomputed, never trusted). */
export function sanitizeMapImage (img) {
  return img && typeof img === 'object' ? parseMapImage(img.mime, img.data) : null
}

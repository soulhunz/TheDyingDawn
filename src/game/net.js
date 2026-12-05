// Address helpers shared by the client and the Electron host.

export const DEFAULT_PORT = 3999
export const TUNNEL_URL_RE = /https:\/\/([a-z0-9-]+)\.trycloudflare\.com/i
const TUNNEL_CODE_RE = /^[a-z0-9]+(-[a-z0-9]+){2,}$/

/** Room code ("ab-cd-ef-gh") or full trycloudflare URL -> https URL; null if not a tunnel address. */
export function tunnelCodeToUrl (input) {
  const s = String(input ?? '').trim().toLowerCase()
  const m = TUNNEL_URL_RE.exec(s)
  if (m) return `https://${m[1]}.trycloudflare.com`
  if (TUNNEL_CODE_RE.test(s)) return `https://${s}.trycloudflare.com`
  return null
}

/**
 * Accepts: room code, trycloudflare URL, "192.168.1.5", "192.168.1.5:3999", "http://host:port".
 * @returns {string} origin to connect to
 */
export function normalizeRoomAddress (input) {
  const raw = String(input ?? '').trim()
  if (!raw) throw new Error('กรอกที่อยู่ห้องหรือรหัสห้องก่อน')
  const tunnel = tunnelCodeToUrl(raw)
  if (tunnel) return tunnel
  let u = raw
  if (!/^https?:\/\//i.test(u)) u = 'http://' + u
  let url
  try {
    url = new URL(u)
  } catch {
    throw new Error('ที่อยู่ห้องไม่ถูกต้อง')
  }
  if (!url.port && url.protocol === 'http:') url.port = String(DEFAULT_PORT)
  return url.origin
}

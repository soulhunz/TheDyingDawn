// Fog of war grid shared by the server and the client: one bit per cell (row-major, 1 = revealed),
// packed into a base64 string so state broadcasts and save files stay small (60x40 map = 400 chars).

const byteLength = (cols, rows) => Math.ceil((cols * rows) / 8)

export function decodeFog (b64, cols, rows) {
  const bits = new Uint8Array(byteLength(cols, rows))
  if (typeof b64 !== 'string' || !b64) return bits
  let bin
  try {
    bin = atob(b64)
  } catch {
    return bits
  }
  const n = Math.min(bin.length, bits.length)
  for (let i = 0; i < n; i++) bits[i] = bin.charCodeAt(i)
  return bits
}

export function encodeFog (bits) {
  let bin = ''
  for (let i = 0; i < bits.length; i++) bin += String.fromCharCode(bits[i])
  return btoa(bin)
}

export function getCell (bits, cols, x, y) {
  const i = y * cols + x
  return (bits[i >> 3] >> (i & 7)) & 1
}

export function setCell (bits, cols, x, y, on) {
  const i = y * cols + x
  if (on) bits[i >> 3] |= 1 << (i & 7)
  else bits[i >> 3] &= ~(1 << (i & 7))
}

export function fillFog (cols, rows, revealed = false) {
  const bits = new Uint8Array(byteLength(cols, rows))
  if (revealed) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) setCell(bits, cols, x, y, true)
  return encodeFog(bits)
}

/** Keep revealed cells at the same coordinates when the map is resized. */
export function resizeFog (b64, oldCols, oldRows, cols, rows) {
  const from = decodeFog(b64, oldCols, oldRows)
  const to = new Uint8Array(byteLength(cols, rows))
  for (let y = 0; y < Math.min(rows, oldRows); y++) {
    for (let x = 0; x < Math.min(cols, oldCols); x++) if (getCell(from, oldCols, x, y)) setCell(to, cols, x, y, true)
  }
  return encodeFog(to)
}

/** True if any cell under a size x size token at (x, y) is revealed. */
export function isAreaRevealed (bits, cols, x, y, size = 1) {
  const rows = Math.floor((bits.length * 8) / cols)
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const cx = x + dx
      const cy = y + dy
      if (cx < cols && cy < rows && getCell(bits, cols, cx, cy)) return true
    }
  }
  return false
}

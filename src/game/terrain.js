export const MAP_LIMITS = { cols: 120, rows: 100 }

export const TERRAIN = {
  difficult: { label: 'พื้นที่เดินยาก (ใช้ระยะ 2 ช่อง)', color: '#4676a1', shape: 'M3 7h18v2H3z M3 11h18v2H3z M3 15h18v2H3z' },
  cover: { label: 'ที่กำบัง (+2 AC)', color: '#80603c', shape: 'M4 5h16v4h-2v5l-6 5-6-5V9H4z' },
  blocked: { label: 'ช่องห้ามเดิน', color: '#9b3938', shape: 'M4 6l2-2 6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6Z' },
  forest: { label: 'ป่า', color: '#518450', shape: 'M12 3 6 12h4l-5 5h6v4h2v-4h6l-5-5h4Z' },
  water: { label: 'น้ำ', color: '#448baf', shape: 'M3 8q3-3 6 0t6 0 6 0v2q-3-3-6 0t-6 0-6 0zm0 6q3-3 6 0t6 0 6 0v2q-3-3-6 0t-6 0-6 0z' },
  sand: { label: 'ทราย', color: '#c69353', shape: 'M3 17q5-8 10-4 3 2 8 1v3Z M9 8h2v2H9z' },
  rock: { label: 'หิน / ภูเขา', color: '#83939d', shape: 'M2 19 9 6l4 7 3-5 6 11zm5-6 2-4 2 4-2-1z' },
  path: { label: 'ทางเดิน', color: '#b49c77', shape: 'M10 3h4v4h-4zm0 7h4v4h-4zm0 7h4v4h-4z' },
  rift: { label: 'รอยแยก', color: '#b668c5', shape: 'M13 2 7 12l5 1-2 9 8-12-6-1z' }
}

export const TERRAIN_PRESETS = {
  northernRealm: 'ภาคเหนือ · ป้อมชายแดนหิมะ',
  southernExpanse: 'ภาคใต้ · ทะเลทรายเกลือ',
  easternRifts: 'ภาคตะวันออก · เขตรอยแยก',
  westernIsles: 'หมู่เกาะ',
  worldTree: 'ใจกลางโลก · ต้นไม้แห่งชีวิต'
}

// Default image pixels per cell for bundled artwork.
export const ARTWORK_CELL_PIXELS = 10
const ARTWORK_PIXELS = {
  northernRealm: [1440, 810, 60],
  southernExpanse: [240, 135],
  easternRifts: [240, 135],
  westernIsles: [1440, 810, 60],
  worldTree: [240, 135]
}

export const ARTWORK_SIZE = Object.fromEntries(Object.entries(ARTWORK_PIXELS).map(([id, [width, height, cellPixels = ARTWORK_CELL_PIXELS]]) => [
  id, { width, height, cellPixels, cols: Math.ceil(width / cellPixels), rows: Math.ceil(height / cellPixels) }
]))

const REGIONAL_ARTWORK = { cols: 480, rows: 270 }
const LEGACY_ARTWORK_SIZE = {
  northernRealm: { cols: 120, rows: 68 },
  southernExpanse: REGIONAL_ARTWORK,
  easternRifts: REGIONAL_ARTWORK,
  westernIsles: REGIONAL_ARTWORK,
  worldTree: REGIONAL_ARTWORK
}

// GM-uploaded map image: the grid comes from image size / pixels per cell
export const CUSTOM_ARTWORK = 'custom'
export const UPLOAD_LIMITS = {
  types: ['image/webp', 'image/png', 'image/jpeg'],
  maxBytes: 3 * 1024 * 1024, // after the app re-encodes the image
  maxFileBytes: 20 * 1024 * 1024, // file picked by the GM
  maxSide: 4096, // the app downscales bigger images before sending (the grid stays the same)
  defaultCellPixels: ARTWORK_CELL_PIXELS,
  minCellPixels: 5,
  maxCellPixels: 300,
  minCells: 6
}

/** Grid for an uploaded image, or null if it doesn't fit the map limits. */
export function customArtworkSize (width, height, cellPixels) {
  const L = UPLOAD_LIMITS
  if (![width, height, cellPixels].every(Number.isInteger)) return null
  if (width < 1 || height < 1 || width > 30000 || height > 30000) return null
  if (cellPixels < L.minCellPixels || cellPixels > L.maxCellPixels) return null
  const cols = Math.round(width / cellPixels)
  const rows = Math.round(height / cellPixels)
  if (cols < L.minCells || rows < L.minCells || cols > MAP_LIMITS.cols || rows > MAP_LIMITS.rows) return null
  return { width, height, cellPixels, cols, rows }
}

export function mapArtworkSize ({ artwork, imageGrid, custom }) {
  if (artwork === CUSTOM_ARTWORK) return custom ? customArtworkSize(custom.width, custom.height, custom.cellPixels) ?? undefined : undefined
  if (!Object.hasOwn(ARTWORK_SIZE, artwork)) return undefined
  return imageGrid ? ARTWORK_SIZE[artwork] : LEGACY_ARTWORK_SIZE[artwork]
}

export function mapGridLimits (map) {
  const artwork = mapArtworkSize(map)
  if (!artwork) return MAP_LIMITS
  if (map.imageGrid) return artwork
  return map.areaLocked
    ? { cols: Math.min(MAP_LIMITS.cols, artwork.cols), rows: Math.min(MAP_LIMITS.rows, artwork.rows) }
    : MAP_LIMITS
}

export function terrainArtwork (preset) {
  return typeof preset === 'string' && Object.hasOwn(ARTWORK_SIZE, preset) ? preset : null
}

export function terrainWithin (tiles, cols, rows, visible = () => true) {
  const result = {}
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const key = `${x},${y}`
      const kind = tiles?.[key]
      if (typeof kind === 'string' && Object.hasOwn(TERRAIN, kind) && visible(x, y)) result[key] = kind
    }
  }
  return result
}

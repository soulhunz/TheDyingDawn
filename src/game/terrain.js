export const MAP_LIMITS = { cols: 120, rows: 100 }

export const TERRAIN = {
  forest: { label: 'ป่า', color: '#518450', shape: 'M12 3 6 12h4l-5 5h6v4h2v-4h6l-5-5h4Z' },
  water: { label: 'น้ำ', color: '#448baf', shape: 'M3 8q3-3 6 0t6 0 6 0v2q-3-3-6 0t-6 0-6 0zm0 6q3-3 6 0t6 0 6 0v2q-3-3-6 0t-6 0-6 0z' },
  sand: { label: 'ทราย', color: '#c69353', shape: 'M3 17q5-8 10-4 3 2 8 1v3Z M9 8h2v2H9z' },
  rock: { label: 'หิน / ภูเขา', color: '#83939d', shape: 'M2 19 9 6l4 7 3-5 6 11zm5-6 2-4 2 4-2-1z' },
  path: { label: 'ทางเดิน', color: '#b49c77', shape: 'M10 3h4v4h-4zm0 7h4v4h-4zm0 7h4v4h-4z' },
  rift: { label: 'รอยแยก', color: '#b668c5', shape: 'M13 2 7 12l5 1-2 9 8-12-6-1z' }
}

export const TERRAIN_PRESETS = {
  worldAtlas: 'แผนที่โลก The Dying Dawn (ภาพรวม)',
  northernRealm: 'ภาคเหนือ · เมืองหลวงและเทือกเขา (ภาพแผนที่)',
  northernCapital: 'ภาคเหนือ · แผนที่ขนาดใหญ่',
  southernExpanse: 'ภาคใต้ · ทะเลทรายเกลือ',
  easternRifts: 'ภาคตะวันออก · เขตรอยแยก',
  westernIsles: 'ภาคตะวันตก · หมู่เกาะเฟืองสมุทร',
  worldTree: 'ใจกลางโลก · ต้นไม้แห่งชีวิต',
  northernVillage: 'หมู่บ้านป่าเหนือ (ภาพแผนที่)',
  grove: 'ป่าต้นไม้แห่งชีวิต',
  islands: 'หมู่เกาะเฟืองสมุทร',
  flats: 'ทะเลทรายเกลือ',
  riftlands: 'เขตรอยแยก'
}

const REGIONAL_ARTWORK = { cols: 480, rows: 270 }

export const ARTWORK_SIZE = {
  worldAtlas: { cols: 120, rows: 68 },
  northernRealm: { cols: 120, rows: 68 },
  northernCapital: REGIONAL_ARTWORK,
  southernExpanse: REGIONAL_ARTWORK,
  easternRifts: REGIONAL_ARTWORK,
  westernIsles: REGIONAL_ARTWORK,
  worldTree: REGIONAL_ARTWORK,
  northernVillage: { cols: 42, rows: 24 }
}

export const WORLD_REGIONS = {
  north: { artwork: 'northernCapital', label: 'เหนือ · เขตอุดมสมบูรณ์', obstacles: 'ป่าทึบ ลำน้ำ น้ำตก และทางผ่านภูเขา', x: 0.37, y: 0.04, w: 0.44, h: 0.40 },
  south: { artwork: 'southernExpanse', label: 'ใต้ · แผ่นดินแห้งผาก', obstacles: 'ทะเลทรายเกลือ หุบเหว และซากโบราณ', x: 0.33, y: 0.53, w: 0.47, h: 0.44 },
  east: { artwork: 'easternRifts', label: 'ตะวันออก · เขตรอยแยก', obstacles: 'รอยแยกมิติ ลาวา และทางข้ามระหว่างผาลอย', x: 0.66, y: 0.18, w: 0.33, h: 0.61 },
  west: { artwork: 'westernIsles', label: 'ตะวันตก · หมู่เกาะและทะเล', obstacles: 'ช่องแคบ โขดหิน และเส้นทางระหว่างเกาะ', x: 0.01, y: 0.15, w: 0.35, h: 0.65 },
  center: { artwork: 'worldTree', label: 'ใจกลางโลก · ต้นไม้แห่งชีวิต', obstacles: 'รากไม้ใหญ่ ทางข้ามลำธาร และชั้นน้ำตก', x: 0.35, y: 0.23, w: 0.31, h: 0.37 }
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

export function terrainPreset (preset, cols, rows) {
  const tiles = {}
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const u = (x + 0.5) / cols
      const v = (y + 0.5) / rows
      const wave = Math.sin(v * Math.PI * 2) * 0.11
      const noise = ((x * 23 + y * 31 + x * y * 7) % 19) / 19
      let kind
      switch (preset) {
        case 'grove':
          if (Math.abs(u - 0.69 - wave) < 0.055 && Math.abs(v - 0.55) > 0.055) kind = 'water'
          else if (Math.abs(v - 0.55) < 0.055) kind = 'path'
          else if (v < 0.16 && noise > 0.4) kind = 'rock'
          else if (noise > 0.38 && Math.hypot(u - 0.45, v - 0.55) > 0.2) kind = 'forest'
          break
        case 'islands': {
          const main = Math.hypot((u - 0.37) * 1.1, v - 0.48)
          const smaller = Math.hypot(u - 0.77, (v - 0.62) * 0.85)
          if (main > 0.28 && smaller > 0.16) kind = 'water'
          else if (main > 0.22 && smaller > 0.12) kind = 'sand'
          else if (noise > 0.63) kind = 'forest'
          else if (Math.abs(v - 0.53) < 0.055) kind = 'path'
          break
        }
        case 'flats':
          kind = Math.abs(u - 0.47 - wave) < 0.075 ? 'path' : noise > 0.83 ? 'rock' : 'sand'
          break
        case 'riftlands':
          if (Math.abs(u - 0.52 - wave * 1.6) < 0.09 && Math.abs(v - 0.5) > 0.085) kind = 'rift'
          else if (Math.abs(v - 0.5) < 0.06) kind = 'path'
          else if (noise > 0.55) kind = 'rock'
          break
      }
      if (kind) tiles[`${x},${y}`] = kind
    }
  }
  return tiles
}

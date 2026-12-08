<template>
  <div class="map-wrap" @wheel.ctrl.prevent="onZoom">
    <div
      ref="boardRef" class="board" :class="{ painting: Boolean(fogMode || wallMode) }"
      :style="{
        width: `${map.cols * cell}px`, height: `${map.rows * cell}px`,
        backgroundColor: theme.bg,
        backgroundImage: `linear-gradient(${theme.grid} 1px, transparent 1px), linear-gradient(90deg, ${theme.grid} 1px, transparent 1px)`,
        backgroundSize: `${cell}px ${cell}px`
      }"
      @click.self="!fogMode && !wallMode && $emit('clear')"
      @pointerdown="onBoardPointerDown"
      @pointermove="onBoardPointerMove"
      @contextmenu.prevent="wallStart = null"
    >
      <canvas v-show="fog.enabled" ref="fogRef" class="fog-layer" :width="map.cols * cell" :height="map.rows * cell" />
      <canvas v-show="lighting.enabled" ref="visionRef" class="fog-layer vision-layer" :width="map.cols * cell" :height="map.rows * cell" />
      <svg class="wall-layer" :class="{ erasing: wallMode === 'erase' }" :width="map.cols * cell" :height="map.rows * cell">
        <g v-for="w in walls" :key="w.id">
          <line
            :x1="w.x1 * cell" :y1="w.y1 * cell" :x2="w.x2 * cell" :y2="w.y2 * cell"
            :class="['wall', { door: w.door, open: w.open, gm: isGm }]"
          />
          <line
            v-if="w.door || wallMode === 'erase'"
            :x1="w.x1 * cell" :y1="w.y1 * cell" :x2="w.x2 * cell" :y2="w.y2 * cell" class="wall-hit"
            @pointerdown.stop @click.stop="onWallClick(w)" @contextmenu.prevent.stop="isGm && w.door && $emit('door-lock', w)"
          >
            <title>{{ wallTitle(w) }}</title>
          </line>
          <text
            v-if="w.door && w.locked" :x="(w.x1 + w.x2) * cell / 2" :y="(w.y1 + w.y2) * cell / 2"
            text-anchor="middle" dominant-baseline="middle" class="door-lock"
          >🔒</text>
        </g>
        <line
          v-if="wallStart && wallHover" class="wall preview" :class="{ door: wallMode === 'door' }"
          :x1="wallStart.x * cell" :y1="wallStart.y * cell" :x2="wallHover.x * cell" :y2="wallHover.y * cell"
        />
        <circle v-if="wallMode && wallMode !== 'erase' && wallHover" :cx="wallHover.x * cell" :cy="wallHover.y * cell" r="5" class="vertex" />
      </svg>
      <div
        v-for="t in shownTokens" :key="t.id"
        class="token"
        :class="{
          selected: t.id === selectedId, target: t.id === targetId, current: t.id === currentId,
          down: t.down, hidden: t.hidden, mine: draggable(t), dragging: drag?.id === t.id
        }"
        :style="tokenStyle(t)"
        @pointerdown.stop="onPointerDown($event, t)"
        @contextmenu.prevent="$emit('target', t.id)"
      >
        <div class="token-face" :style="{ background: t.color }">
          <span>{{ initials(t.name) }}</span>
        </div>
        <div class="hp-bar"><div :style="{ width: `${Math.round((t.hp / t.maxHp) * 100)}%`, background: hpColor(t) }" /></div>
        <div class="token-name">{{ t.name }}</div>
        <q-icon v-if="t.hidden" name="visibility_off" class="hidden-icon" size="14px" />
        <q-icon v-if="t.locked" name="lock" class="lock-icon" size="12px" />
        <q-tooltip anchor="top middle" self="bottom middle" :delay="400">
          {{ t.name }} · HP {{ t.hp }}/{{ t.maxHp }} · AC {{ t.ac }}
          <span v-if="t.conditions?.length"><br>{{ t.conditions.join(', ') }}</span>
        </q-tooltip>
      </div>
    </div>
    <div class="zoom-ctl dawn-panel row items-center no-wrap">
      <template v-if="isGm">
        <q-btn flat dense round size="sm" icon="border_style" :color="wallMode === 'wall' ? 'primary' : undefined" @click="toggleWallMode('wall')">
          <q-tooltip>วาดกำแพง (คลิกทีละจุด · คลิกขวา/Esc เพื่อจบ)</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="sm" icon="sensor_door" :color="wallMode === 'door' ? 'primary' : undefined" @click="toggleWallMode('door')">
          <q-tooltip>วางประตู (คลิกประตูเพื่อเปิด/ปิด · คลิกขวาเพื่อล็อก)</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="sm" icon="layers_clear" :color="wallMode === 'erase' ? 'negative' : undefined" @click="toggleWallMode('erase')">
          <q-tooltip>ลบกำแพง/ประตู (คลิกที่เส้น)</q-tooltip>
        </q-btn>
        <q-btn
          v-if="lighting.enabled" flat dense round size="sm" :icon="preview ? 'visibility' : 'preview'" :color="preview ? 'amber-5' : undefined"
          @click="preview = !preview"
        >
          <q-tooltip>{{ preview ? 'กลับเป็นมุมมอง GM' : 'ดูแบบผู้เล่น (สิ่งที่ปาร์ตี้มองเห็น)' }}</q-tooltip>
        </q-btn>
        <q-separator vertical spaced />
      </template>
      <template v-if="isGm && fog.enabled">
        <q-btn flat dense round size="sm" icon="flashlight_on" :color="fogMode === 'reveal' ? 'primary' : undefined" @click="toggleFogMode('reveal')">
          <q-tooltip>แปรงเปิดหมอก (ลากบนแผนที่)</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="sm" icon="cloud" :color="fogMode === 'hide' ? 'primary' : undefined" @click="toggleFogMode('hide')">
          <q-tooltip>แปรงปิดหมอก</q-tooltip>
        </q-btn>
        <q-btn flat dense no-caps size="sm" :label="`${brush}×${brush}`" @click="cycleBrush"><q-tooltip>ขนาดแปรง</q-tooltip></q-btn>
        <q-separator vertical spaced />
      </template>
      <q-btn flat dense round icon="remove" size="sm" @click="cell = Math.max(24, cell - 6)" />
      <q-btn flat dense round icon="add" size="sm" @click="cell = Math.min(96, cell + 6)" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { MAP_THEMES, initialOf } from '@/game/rules.js'
import { decodeFog, getCell, isAreaRevealed } from '@/game/fog.js'

const props = defineProps({
  map: { type: Object, required: true },
  tokens: { type: Array, required: true },
  selectedId: { type: String, default: null },
  targetId: { type: String, default: null },
  currentId: { type: String, default: null },
  canMove: { type: Function, required: true },
  fog: { type: Object, default: () => ({ enabled: false, revealed: '' }) },
  walls: { type: Array, default: () => [] },
  // cells currently seen (fog bitset format); for the GM: the whole party
  vision: { type: String, default: '' },
  lighting: { type: Object, default: () => ({ enabled: false }) },
  isGm: { type: Boolean, default: false }
})
const emit = defineEmits(['select', 'target', 'move', 'clear', 'fog', 'wall', 'wall-remove', 'door', 'door-lock'])

const boardRef = ref(null)
const fogRef = ref(null)
const visionRef = ref(null)
const cell = ref(48)
const drag = ref(null)
const fogMode = ref(null) // null | 'reveal' | 'hide'
const brush = ref(1)
const wallMode = ref(null) // null | 'wall' | 'door' | 'erase'
const wallStart = ref(null)
const wallHover = ref(null)
// GM: draw the map as the party sees it
const preview = ref(false)
const asPlayer = computed(() => !props.isGm || (preview.value && props.lighting.enabled))
// cells painted locally but not yet confirmed by the server: { reveal, cells: Map, done }
let paint = null

const theme = computed(() => MAP_THEMES[props.map.theme] ?? MAP_THEMES.dungeon)
const sizeOf = t => t.size ?? 1

// players only receive what they can see; the GM preview hides the rest locally
const shownTokens = computed(() => {
  if (!props.isGm || !preview.value || !props.lighting.enabled) return props.tokens
  const { cols, rows } = props.map
  const seen = decodeFog(props.vision, cols, rows)
  const fogBits = props.fog.enabled ? decodeFog(props.fog.revealed, cols, rows) : null
  return props.tokens.filter(t => t.kind === 'pc' || t.ownerId || (!t.hidden &&
    (!fogBits || isAreaRevealed(fogBits, cols, t.x, t.y, sizeOf(t))) && isAreaRevealed(seen, cols, t.x, t.y, sizeOf(t))))
})
const draggable = t => props.canMove(t) && (props.isGm || !t.locked)

function initials (name) {
  const s = String(name ?? '?').trim()
  const num = /\s(\d+)$/.exec(s)
  return initialOf(s) + (num ? num[1] : '')
}

function hpColor (t) {
  const r = t.hp / t.maxHp
  return r > 0.5 ? '#4caf50' : r > 0.25 ? '#e0a526' : '#d9534f'
}

function tokenStyle (t) {
  const pos = drag.value?.id === t.id ? drag.value : t
  const px = cell.value * sizeOf(t)
  return { width: `${px}px`, height: `${px}px`, fontSize: `${Math.min(2, sizeOf(t))}em`, transform: `translate(${pos.x * cell.value}px, ${pos.y * cell.value}px)` }
}

function cellFromEvent (e) {
  const rect = boardRef.value.getBoundingClientRect()
  return {
    x: Math.min(props.map.cols - 1, Math.max(0, Math.floor((e.clientX - rect.left) / cell.value))),
    y: Math.min(props.map.rows - 1, Math.max(0, Math.floor((e.clientY - rect.top) / cell.value)))
  }
}

function onPointerDown (e, t) {
  if (e.button !== 0 || fogMode.value) return
  // clicking another token while one of mine is selected = choose target
  if (props.selectedId && props.selectedId !== t.id && !props.canMove(t)) {
    emit('target', t.id)
    return
  }
  emit('select', t.id)
  if (!draggable(t)) return
  const el = e.currentTarget
  el.setPointerCapture(e.pointerId)
  const start = cellFromEvent(e)
  const grab = { x: start.x - t.x, y: start.y - t.y }
  const size = sizeOf(t)
  drag.value = { id: t.id, x: t.x, y: t.y, moved: false }
  const move = ev => {
    const c = cellFromEvent(ev)
    const x = Math.min(props.map.cols - size, Math.max(0, c.x - grab.x))
    const y = Math.min(props.map.rows - size, Math.max(0, c.y - grab.y))
    if (x !== drag.value.x || y !== drag.value.y) drag.value = { ...drag.value, x, y, moved: true }
  }
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    const d = drag.value
    drag.value = null
    if (d?.moved && (d.x !== t.x || d.y !== t.y)) emit('move', { id: t.id, x: d.x, y: d.y })
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}

function onZoom (e) {
  cell.value = Math.min(96, Math.max(24, cell.value + (e.deltaY < 0 ? 4 : -4)))
}

// ---------- fog of war ----------
function toggleFogMode (mode) {
  fogMode.value = fogMode.value === mode ? null : mode
}

function cycleBrush () {
  brush.value = brush.value >= 5 ? 1 : brush.value + 2
}

function drawFog () {
  const cv = fogRef.value
  if (!cv || !props.fog.enabled) return
  const ctx = cv.getContext('2d')
  const { cols, rows } = props.map
  const c = cell.value
  const bits = decodeFog(props.fog.revealed, cols, rows)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.fillStyle = asPlayer.value ? 'rgba(8, 6, 5, 0.95)' : 'rgba(0, 0, 0, 0.45)'
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let revealed = getCell(bits, cols, x, y) === 1
      if (paint?.cells.has(`${x},${y}`)) revealed = paint.reveal
      if (!revealed) ctx.fillRect(x * c, y * c, c, c)
    }
  }
}

// ---------- dynamic lighting ----------
/** Cells out of sight: dark for players (explored cells stay faintly visible), a light tint for the GM. */
function drawVision () {
  const cv = visionRef.value
  if (!cv) return
  const ctx = cv.getContext('2d')
  ctx.clearRect(0, 0, cv.width, cv.height)
  if (!props.lighting.enabled) return
  const { cols, rows } = props.map
  const c = cell.value
  const seen = decodeFog(props.vision, cols, rows)
  const fogBits = props.fog.enabled ? decodeFog(props.fog.revealed, cols, rows) : null
  ctx.fillStyle = asPlayer.value ? 'rgba(4, 3, 8, 0.78)' : 'rgba(30, 10, 60, 0.28)'
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (getCell(seen, cols, x, y)) continue
      // unexplored fog is already drawn opaque by the fog layer
      if (asPlayer.value && fogBits && !getCell(fogBits, cols, x, y)) continue
      ctx.fillRect(x * c, y * c, c, c)
    }
  }
}

function toggleWallMode (mode) {
  wallMode.value = wallMode.value === mode ? null : mode
  wallStart.value = null
  if (wallMode.value) fogMode.value = null
}

function vertexFromEvent (e) {
  const rect = boardRef.value.getBoundingClientRect()
  return {
    x: Math.min(props.map.cols, Math.max(0, Math.round((e.clientX - rect.left) / cell.value))),
    y: Math.min(props.map.rows, Math.max(0, Math.round((e.clientY - rect.top) / cell.value)))
  }
}

function onWallPointerDown (e) {
  const v = vertexFromEvent(e)
  const start = wallStart.value
  if (!start) { wallStart.value = v; return }
  if (v.x === start.x && v.y === start.y) { wallStart.value = null; return }
  const door = wallMode.value === 'door'
  emit('wall', { x1: start.x, y1: start.y, x2: v.x, y2: v.y, door })
  // walls chain from point to point; a door is a single segment
  wallStart.value = door ? null : v
}

function onBoardPointerMove (e) {
  wallHover.value = wallMode.value && wallMode.value !== 'erase' ? vertexFromEvent(e) : null
}

function onWallClick (w) {
  if (wallMode.value === 'erase') emit('wall-remove', w.id)
  else if (w.door) emit('door', w.id)
}

function wallTitle (w) {
  if (wallMode.value === 'erase') return 'คลิกเพื่อลบ'
  if (!w.door) return 'กำแพง'
  return `ประตู${w.open ? ' (เปิด)' : ' (ปิด)'}${w.locked ? ' · ล็อก' : ''} — คลิกเพื่อ${w.open ? 'ปิด' : 'เปิด'}`
}

function onKey (e) {
  if (e.key === 'Escape') {
    if (wallStart.value) wallStart.value = null
    else wallMode.value = null
  }
}

function onBoardPointerDown (e) {
  if (wallMode.value && props.isGm && e.button === 0) {
    if (wallMode.value !== 'erase') onWallPointerDown(e)
    return
  }
  if (!fogMode.value || !props.isGm || e.button !== 0) return
  const el = boardRef.value
  el.setPointerCapture(e.pointerId)
  const current = { reveal: fogMode.value === 'reveal', cells: new Map(), done: false }
  paint = current
  const r = Math.floor(brush.value / 2)
  const add = ev => {
    const c = cellFromEvent(ev)
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = c.x + dx
        const y = c.y + dy
        if (x >= 0 && y >= 0 && x < props.map.cols && y < props.map.rows) current.cells.set(`${x},${y}`, [x, y])
      }
    }
    drawFog()
  }
  const up = () => {
    el.removeEventListener('pointermove', add)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    current.done = true
    if (current.cells.size) emit('fog', { reveal: current.reveal, cells: [...current.cells.values()] })
    // keep the preview until the server confirms (or give up if nothing comes back)
    setTimeout(() => { if (paint === current) { paint = null; drawFog() } }, 2000)
  }
  add(e)
  el.addEventListener('pointermove', add)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}

watch(() => props.fog.revealed, () => {
  if (paint?.done) paint = null
  drawFog()
})
watch([() => props.fog.enabled, () => props.isGm, () => props.map.cols, () => props.map.rows, cell, asPlayer], () => nextTick(drawFog))
watch(() => props.fog.enabled, on => { if (!on) fogMode.value = null })
watch([() => props.vision, () => props.lighting.enabled, () => props.fog.revealed, () => props.fog.enabled,
  () => props.map.cols, () => props.map.rows, cell, asPlayer], () => nextTick(drawVision))
watch(fogMode, m => { if (m) wallMode.value = null })
watch(() => props.isGm, gm => { if (!gm) { wallMode.value = null; preview.value = false } })
onMounted(() => {
  drawFog()
  drawVision()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped lang="scss">
.map-wrap {
  position: relative;
  overflow: auto;
  width: 100%;
  height: 100%;
  padding: 24px;
}
.board {
  position: relative;
  margin: auto;
  border: 2px solid var(--dawn-line);
  border-radius: 6px;
  box-shadow: 0 0 40px rgba(0, 0, 0, 0.6) inset, 0 10px 40px rgba(0, 0, 0, 0.5);
  user-select: none;
  touch-action: none;
  &.painting { cursor: crosshair; }
  &.painting .token { pointer-events: none; }
}
.fog-layer {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: 0;
}
.vision-layer { filter: blur(4px); }
.wall-layer {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: 2;
  overflow: visible;
}
.wall {
  stroke: rgba(240, 222, 190, 0.75);
  stroke-width: 3;
  stroke-linecap: round;
  &.gm { stroke: #d9734f; stroke-width: 4; }
  &.door { stroke: #c58b3a; stroke-width: 7; }
  &.door.open { stroke-dasharray: 6 6; opacity: 0.55; }
  &.preview { stroke: #f6c46a; stroke-dasharray: 8 5; opacity: 0.9; }
}
.wall-hit {
  stroke: transparent;
  stroke-width: 16;
  stroke-linecap: round;
  pointer-events: stroke;
  cursor: pointer;
  &:hover { stroke: rgba(246, 196, 106, 0.3); }
}
.erasing .wall-hit:hover { stroke: rgba(255, 82, 82, 0.45); }
.door-lock { font-size: 13px; pointer-events: none; }
.vertex { fill: #f6c46a; stroke: #000; stroke-width: 1.5; }
.token {
  position: absolute;
  top: 0;
  left: 0;
  padding: 3px;
  transition: transform 0.18s ease;
  touch-action: none;
  z-index: 1;
  &.mine { cursor: grab; }
  &.dragging { transition: none; cursor: grabbing; z-index: 5; opacity: 0.85; }
  &.down .token-face { filter: grayscale(1) brightness(0.5); }
  &.hidden { opacity: 0.55; }
  &.selected .token-face { box-shadow: 0 0 0 3px #f6c46a, 0 0 14px #f6c46a; }
  &.target .token-face { box-shadow: 0 0 0 3px #ff5252, 0 0 16px #ff5252; }
  &.current::after {
    content: '';
    position: absolute;
    inset: -2px;
    border: 2px dashed #f6c46a;
    border-radius: 50%;
    animation: spin 6s linear infinite;
    pointer-events: none;
  }
}
.token-face {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid rgba(0, 0, 0, 0.6);
  color: #fff;
  font-weight: 700;
  font-size: 0.85em;
  text-shadow: 0 1px 2px #000;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
}
.hp-bar {
  position: absolute;
  left: 15%;
  right: 15%;
  bottom: -1px;
  height: 4px;
  background: rgba(0, 0, 0, 0.7);
  border-radius: 2px;
  overflow: hidden;
  > div { height: 100%; }
}
.token-name {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 10px;
  color: #f3e9dc;
  text-shadow: 0 1px 2px #000, 0 0 4px #000;
  pointer-events: none;
}
.hidden-icon { position: absolute; top: 0; right: 0; color: #fff; }
.lock-icon { position: absolute; top: 0; left: 0; color: #f6c46a; }
.zoom-ctl { position: sticky; float: right; bottom: 8px; right: 8px; padding: 2px; z-index: 10; width: fit-content; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>

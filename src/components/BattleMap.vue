<template>
  <div class="map-frame">
  <div ref="mapWrap" class="map-wrap" @wheel.prevent="onZoom">
    <div
      ref="mapSurface" class="map-surface" :class="{ panning: isPanning || areaDrag, 'selecting-area': selectingArea, 'cropped-area': croppedArea }" :style="surfaceStyle"
      @pointerdown.self="onSurfacePointerDown" @pointermove="onBoardPointerMove"
      @pointerup="onSurfacePointerUp" @pointercancel="onSurfacePointerCancel" @lostpointercapture="onSurfacePointerCancel"
    >
    <div
      v-show="!selectingArea" ref="boardRef" class="board"
      :class="{ painting: Boolean(fogMode || wallMode || terrainMode), 'terrain-painting': terrainMode, 'pan-tool': panTool, panning: isPanning, 'choosing-cell': walkPreviewEnabled || placing, 'placing-token': placing, 'invalid-placement': placing && placementHover && !validPlacementHover }"
      :style="{
        width: `${map.cols * cell}px`, height: `${map.rows * cell}px`,
        left: `${(croppedArea ? 0 : origin.x) * cell}px`, top: `${(croppedArea ? 0 : origin.y) * cell}px`,
        backgroundImage: boardImage,
        backgroundSize: `${cell}px ${cell}px`
      }"
      @pointermove="hoverBoardCell"
      @pointerleave="clearBoardHover"
      @pointerdown="onBoardPointerDown"
      @contextmenu.prevent="wallStart = null"
    >
      <canvas ref="terrainRef" class="terrain-layer" :width="map.cols * TERRAIN_PIXELS" :height="map.rows * TERRAIN_PIXELS" />
      <canvas v-show="fog.enabled" ref="fogRef" class="fog-layer" :width="map.cols" :height="map.rows" />
      <canvas v-show="lighting.enabled" ref="visionRef" class="fog-layer vision-layer" :width="map.cols" :height="map.rows" />
      <q-btn v-for="point in scenePoints" :key="point.id" class="scene-point"
        :class="{ 'no-pointer-events': placingPoint || placing || aiming || walkPreviewEnabled || fogMode || terrainMode || wallMode || panTool }"
        :style="{ left: `${(point.x + .8) * cell}px`, top: `${(point.y + .2) * cell}px` }"
        dense round size="sm" :color="point.done ? 'positive' : 'primary'" :icon="point.done ? 'check' : 'flag'"
        :aria-label="point.title" @pointerdown.stop @click.stop="emit('select-point', point.id)">
        <q-tooltip>{{ point.title }}<template v-if="point.done"> · สำเร็จ</template></q-tooltip>
      </q-btn>
      <svg v-if="placing" class="walk-overlay" :viewBox="`0 0 ${map.cols} ${map.rows}`" aria-hidden="true">
        <path class="placement-cells" :d="placementGridPath" />
        <rect v-if="placementHover" class="placement-hover" :class="{ 'placement-hover-invalid': !validPlacementHover }"
          :x="placementHover.x + .05" :y="placementHover.y + .05" width=".9" height=".9" rx=".12" />
        <rect v-if="placementSelection" class="placement-selected" :class="{ 'placement-hover-invalid': !validPlacementSelection }"
          :x="placementSelection.x + .05" :y="placementSelection.y + .05" width=".9" height=".9" rx=".12" />
      </svg>
      <div v-if="placing && placementSelection" class="token placement-ghost"
        :style="tokenStyle({ ...placementSelection, size: 1 })" aria-hidden="true">
        <div class="token-face token-base" :style="{ background: placing.color }" />
        <div class="token-profile" :style="{ '--token-color': placing.color }">
          <img v-if="characterPortrait(placing)" :src="characterPortrait(placing)" alt="">
          <span v-else>{{ initials(placing.name) }}</span>
        </div>
      </div>
      <svg v-if="reachable.size" class="walk-overlay" :viewBox="`0 0 ${map.cols} ${map.rows}`" aria-hidden="true">
        <rect v-for="[key, step] in reachable" :key="key" class="walk-cell"
          :x="step.x + .06" :y="step.y + .06" width=".88" height=".88" rx=".12" />
        <polyline v-if="previewRoute.length" class="walk-path" :points="routePoints" />
        <rect v-if="walkTarget && previewRoute.length" class="walk-destination" :x="walkTarget.x + .03" :y="walkTarget.y + .03"
          :width="sizeOf(walkToken) - .06" :height="sizeOf(walkToken) - .06" rx=".12" />
      </svg>
      <svg v-if="aiming" class="walk-overlay" :viewBox="`0 0 ${map.cols} ${map.rows}`" aria-hidden="true">
        <rect v-for="key in attackCells" :key="key" class="attack-cell"
          :x="Number(key.split(',')[0]) + .06" :y="Number(key.split(',')[1]) + .06" width=".88" height=".88" rx=".12" />
        <rect v-for="key in effectCells" :key="`effect-${key}`" class="skill-effect-cell"
          :x="Number(key.split(',')[0]) + .06" :y="Number(key.split(',')[1]) + .06" width=".88" height=".88" rx=".12" />
      </svg>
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
          <svg
            v-if="w.door && w.locked" :x="(w.x1 + w.x2) * cell / 2" :y="(w.y1 + w.y2) * cell / 2"
            width="16" height="16" viewBox="0 0 16 16" class="door-lock" aria-hidden="true"
          >
            <path d="M8 1 14 4v8l-6 3-6-3V4Z" fill="#2f2017" stroke="#dcaa68" />
            <path d="M6 7V6a2 2 0 0 1 4 0v1M5 7h6v4H5z" fill="none" stroke="#f6cf92" />
          </svg>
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
          'attack-eligible': aiming && eligibleTargets.has(t.id),
          down: t.down, hidden: t.hidden, mine: canWalk(t), 'top-cell': t.y === 0
        }"
        :style="tokenStyle(t)"
        @pointerdown.stop="onPointerDown($event, t)"
        @contextmenu.prevent="$emit('target', t.id)"
      >
        <template v-if="characters[t.characterId]">
          <div class="token-face token-base" :style="{ background: t.color }" aria-hidden="true" />
          <button type="button" class="token-profile" :style="{ '--token-color': t.color }"
            :aria-label="aiming ? `เลือกเป้าหมาย ${t.name}` : `ดูข้อมูล ${t.name}`" @pointerdown.left.stop
            @click.stop="aiming ? emit('target', t.id) : emit('view-character', characters[t.characterId])">
            <img v-if="characterPortrait(characters[t.characterId])" :src="characterPortrait(characters[t.characterId])" alt="" draggable="false">
            <span v-else>{{ initials(t.name) }}</span>
          </button>
        </template>
        <div v-else class="token-face" :style="{ background: t.color }">
          <span>{{ initials(t.name) }}</span>
        </div>
        <div class="hp-bar"><div :style="{ width: `${Math.round((t.hp / t.maxHp) * 100)}%`, background: hpColor(t) }" /></div>
        <div class="token-name">{{ t.name }}</div>
        <q-icon v-if="t.hidden" name="visibility_off" class="hidden-icon" size="14px" />
        <q-icon v-if="t.locked" name="lock" class="lock-icon" size="12px" />
        <q-tooltip anchor="top middle" self="bottom middle" :delay="400">
          {{ t.name }} · HP {{ t.hp }}/{{ t.maxHp }} · AC {{ t.ac }}
          <span v-if="canWalk(t)"><br>คลิกฐานเพื่อเลือกเดิน</span>
          <span v-if="t.conditions?.length"><br>{{ t.conditions.join(', ') }}</span>
        </q-tooltip>
      </div>
    </div>
      <div v-if="selectingArea && areaDraft" class="area-preview" :style="areaPreviewStyle" />
    </div>
  </div>
    <div v-if="placing" class="walk-confirm dawn-panel">
      <span>{{ placementSelection ? `วาง ${placing.name}` : `เลือกช่องว่างเพื่อวาง ${placing.name}` }}</span>
      <span v-if="placementDisplayCell" class="text-caption" :class="validPlacementDisplay ? 'text-primary' : 'text-negative'">
        คอลัมน์ {{ placementDisplayCell.x + 1 }} · แถว {{ placementDisplayCell.y + 1 }}{{ validPlacementDisplay ? '' : ' · วางไม่ได้' }}
      </span>
      <q-btn flat dense no-caps label="ยกเลิก" :disable="placingBusy" @click="emit('cancel-place')" />
      <q-btn unelevated dense no-caps color="primary" icon="check" label="ยืนยันการวาง"
        :disable="!validPlacementSelection" :loading="placingBusy" @click="confirmPlacement" />
    </div>
    <div v-else-if="walkTarget && previewRoute.length" class="walk-confirm dawn-panel">
      <span>ใช้ระยะ {{ previewCost }} ช่อง · เหลือ {{ walkAllowance - previewCost }}</span>
      <q-btn flat dense no-caps label="ยกเลิก" :disable="walking" @click="walkTarget = null" />
      <q-btn unelevated dense no-caps color="primary" icon="check" label="ยืนยันการเดิน" :loading="walking" @click="confirmRoute" />
    </div>
    <Teleport v-if="toolRail" :to="toolRail">
      <div class="map-controls" role="group" aria-label="เครื่องมือแผนที่">
      <template v-if="selectingArea">
        <span>
          กรอบ {{ areaDraft.cols }} × {{ areaDraft.rows }} ช่อง
          <q-tooltip>ลากในกรอบเพื่อย้ายกรอบ · ลากนอกกรอบเพื่อเลื่อนภาพ · คลิกนอกกรอบเพื่อวาง</q-tooltip>
        </span>
        <q-btn flat dense no-caps size="sm" icon="close" label="ยกเลิก" @click="cancelAreaSelection" />
        <q-btn unelevated dense no-caps size="sm" color="primary" icon="check" label="ยืนยันเขตเล่น" :disable="!areaDraft || Boolean(areaDrag)" @click="confirmArea" />
      </template>
        <template v-else>
            <template v-if="isGm">
              <q-btn flat dense round icon="block" size="sm" :color="terrainMode === 'blocked' ? 'primary' : undefined"
                aria-label="ระบายช่องห้ามเดิน" @click="selectTerrain(terrainMode === 'blocked' ? null : 'blocked')">
                <q-tooltip>ระบายช่องห้ามเดิน</q-tooltip>
              </q-btn>
              <q-btn flat dense round icon="layers_clear" size="sm" :color="terrainMode === 'erase-blocked' ? 'primary' : undefined"
                aria-label="ลบช่องห้ามเดิน" :aria-pressed="terrainMode === 'erase-blocked'" @click="selectTerrain(terrainMode === 'erase-blocked' ? null : 'erase-blocked')">
                <q-tooltip>ลบช่องห้ามเดิน</q-tooltip>
              </q-btn>
              <q-btn v-if="artworkSize" flat dense round icon="my_location" size="sm" aria-label="เลือกเขตเล่นบนภาพ" @click="beginAreaSelection()">
                <q-tooltip>เลือกเขตเล่นบนภาพ</q-tooltip>
              </q-btn>
              <q-btn flat dense no-caps size="sm" icon="palette" :color="terrainMode ? 'primary' : undefined" aria-label="แปรงภูมิประเทศ">
                <q-tooltip>แปรงภูมิประเทศ</q-tooltip>
                <q-menu auto-close anchor="center left" self="center right" :offset="[8, 0]">
                  <q-list dense style="min-width: 180px">
                    <q-item v-for="(tile, kind) in TERRAIN" :key="kind" clickable :active="terrainMode === kind" @click="selectTerrain(kind)">
                      <q-item-section avatar><span class="terrain-swatch" :style="{ background: tile.color }" /></q-item-section>
                      <q-item-section>{{ tile.label }}</q-item-section>
                    </q-item>
                    <q-item clickable :active="terrainMode === 'erase'" @click="selectTerrain('erase')"><q-item-section>ลบภูมิประเทศ</q-item-section></q-item>
                    <q-item v-if="terrainMode" clickable @click="selectTerrain(null)"><q-item-section>ออกจากแปรง</q-item-section></q-item>
                  </q-list>
                </q-menu>
              </q-btn>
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
                v-if="lighting.enabled || fog.enabled" flat dense round size="sm" :icon="preview ? 'visibility' : 'preview'" :color="preview ? 'amber-5' : undefined"
                @click="preview = !preview"
              >
                <q-tooltip>{{ preview ? 'กลับเป็นมุมมอง GM' : 'ดูแบบผู้เล่น (สิ่งที่ปาร์ตี้มองเห็น)' }}</q-tooltip>
              </q-btn>
              <q-separator dark spaced />
            </template>
            <template v-if="isGm && fog.enabled">
              <q-btn flat dense round size="sm" icon="flashlight_on" :color="fogMode === 'reveal' ? 'primary' : undefined" @click="toggleFogMode('reveal')">
                <q-tooltip>แปรงเปิดหมอก (ลากบนแผนที่)</q-tooltip>
              </q-btn>
              <q-btn flat dense round size="sm" icon="cloud" :color="fogMode === 'hide' ? 'primary' : undefined" @click="toggleFogMode('hide')">
                <q-tooltip>แปรงปิดหมอก</q-tooltip>
              </q-btn>
              <q-separator dark spaced />
            </template>
            <q-btn v-if="isGm && (fog.enabled || terrainMode)" flat dense no-caps size="sm" :label="`${brush}×${brush}`" @click="cycleBrush"><q-tooltip>ขนาดแปรง</q-tooltip></q-btn>
            <q-btn flat dense round icon="pan_hand" size="sm" :color="panTool ? 'primary' : undefined" aria-label="เครื่องมือเลื่อนแผนที่"
              :aria-pressed="panTool" @click="togglePanTool"
            ><q-tooltip>เครื่องมือเลื่อนแผนที่</q-tooltip></q-btn>
            <q-btn flat dense round icon="grid_on" size="sm" aria-label="พอดีหน้าจอ" @click="fitMap"><q-tooltip>ดูแผนที่ทั้งหมด</q-tooltip></q-btn>
            <q-btn flat dense round icon="remove" size="sm" aria-label="ซูมออก" :disable="cell <= MIN_CELL" @click="zoomBy(-1)" />
            <q-btn flat dense round icon="add" size="sm" aria-label="ซูมเข้า" :disable="cell >= 96" @click="zoomBy(1)" />
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { MAP_THEMES, initialOf } from '@/game/rules.js'
import { characterPortrait } from '@/game/characterForms.js'
import { canPlaceToken, cellKey, reachableCells, routeTo, walkRules, walkStepCost } from '@/game/tactics.js'
import { TERRAIN, mapArtworkSize, mapGridLimits } from '@/game/terrain.js'
import northernRealm from '@/assets/maps/northern-fortress.webp'
import southernExpanse from '@/assets/maps/southern-expanse.webp'
import easternRifts from '@/assets/maps/eastern-rifts.webp'
import westernIsles from '@/assets/maps/western-isles.webp'
import worldTree from '@/assets/maps/world-tree.webp'
import { decodeFog, getCell, isAreaRevealed } from '@/game/fog.js'

const props = defineProps({
  map: { type: Object, required: true },
  toolRail: { type: Object, default: null },
  tokens: { type: Array, required: true },
  characters: { type: Object, default: () => ({}) },
  walkAllowance: { type: Number, default: 0 },
  walking: { type: Boolean, default: false },
  placing: { type: Object, default: null },
  placingBusy: { type: Boolean, default: false },
  placingPoint: Boolean,
  scenePoints: { type: Array, default: () => [] },
  aiming: { type: Object, default: null },
  areaMode: Boolean,
  effectCells: { type: Set, default: () => new Set() },
  attackCells: { type: Set, default: () => new Set() },
  eligibleTargets: { type: Set, default: () => new Set() },
  selectedId: { type: String, default: null },
  targetId: { type: String, default: null },
  currentId: { type: String, default: null },
  canMove: { type: Function, required: true },
  fog: { type: Object, default: () => ({ enabled: false, revealed: '' }) },
  previewFog: { type: String, default: '' },
  walls: { type: Array, default: () => [] },
  // cells currently seen (fog bitset format); for the GM: the whole party
  vision: { type: String, default: '' },
  lighting: { type: Object, default: () => ({ enabled: false }) },
  isGm: { type: Boolean, default: false },
  // blob URL of a GM-uploaded map image (map.artwork === 'custom')
  customArtworkUrl: { type: String, default: null }
})
const emit = defineEmits(['select', 'target', 'view-character', 'walk', 'place-character', 'cancel-place', 'cancel-aim', 'area-hover', 'area-center', 'clear', 'fog', 'terrain', 'play-area', 'wall', 'wall-remove', 'door', 'door-lock', 'place-point', 'select-point', 'cancel-point'])

const TERRAIN_PIXELS = 12
const MIN_CELL = 0.5
const mapWrap = ref(null)
const mapSurface = ref(null)
const boardRef = ref(null)
const terrainRef = ref(null)
const fogRef = ref(null)
const visionRef = ref(null)
const cell = ref(48)
const walkTarget = ref(null)
const hoverCell = ref(null)
const placementHover = ref(null)
const placementSelection = ref(null)
let boardTap = null
const fogMode = ref(null) // null | 'reveal' | 'hide'
const terrainMode = ref(null)
const panTool = ref(false)
const selectingArea = ref(false)
const areaDraft = ref(null)
const areaDrag = ref(null)
const isPanning = ref(false)
let pan = null
let skipBoardClick = false
const brush = ref(1)
const wallMode = ref(null) // null | 'wall' | 'door' | 'erase'
const wallStart = ref(null)
const wallHover = ref(null)
// GM: draw the map as the party sees it
const preview = ref(false)
const asPlayer = computed(() => !props.isGm || preview.value)
const fogRevealed = computed(() => preview.value && props.isGm ? (props.previewFog || props.fog.revealed) : props.fog.revealed)
// cells painted locally but not yet confirmed by the server: { reveal, cells: Map, done }
let paint = null

const theme = computed(() => MAP_THEMES[props.map.theme] ?? MAP_THEMES.dungeon)
const artworkById = { northernRealm, southernExpanse, easternRifts, westernIsles, worldTree }
const artworkSize = computed(() => mapArtworkSize(props.map))
const artworkUrl = computed(() => props.map.artwork === 'custom' ? props.customArtworkUrl : artworkById[props.map.artwork])
const origin = computed(() => ({ x: props.map.originX ?? 0, y: props.map.originY ?? 0 }))
const croppedArea = computed(() => props.map.areaLocked && !selectingArea.value)
const surfaceSize = computed(() => {
  if (croppedArea.value) return props.map
  return {
    cols: Math.max(artworkSize.value?.cols ?? 0, origin.value.x + props.map.cols),
    rows: Math.max(artworkSize.value?.rows ?? 0, origin.value.y + props.map.rows)
  }
})
const areaPreviewStyle = computed(() => {
  const area = areaDraft.value
  return { left: `${area.originX * cell.value}px`, top: `${area.originY * cell.value}px`,
    width: `${area.cols * cell.value}px`, height: `${area.rows * cell.value}px` }
})
const surfaceStyle = computed(() => {
  const size = artworkSize.value
  // stretch the artwork over whole cells so no half row/column is left empty
  const imageCols = size?.cols
  const imageRows = size?.rows
  return {
    width: `${surfaceSize.value.cols * cell.value}px`,
    height: `${surfaceSize.value.rows * cell.value}px`,
    backgroundColor: theme.value.bg,
    backgroundImage: size && artworkUrl.value ? `url("${artworkUrl.value}")` : undefined,
    backgroundSize: size ? `${imageCols * cell.value}px ${imageRows * cell.value}px` : undefined,
    backgroundPosition: croppedArea.value ? `${-origin.value.x * cell.value}px ${-origin.value.y * cell.value}px` : undefined
  }
})
const boardImage = computed(() => {
  if (cell.value < 3) return 'none'
  const grid = artworkSize.value ? 'rgba(21, 21, 17, .43)' : theme.value.grid
  return `linear-gradient(${grid} 1px, transparent 1px), linear-gradient(90deg, ${grid} 1px, transparent 1px)`
})
const sizeOf = t => t.size ?? 1

// players only receive what they can see; the GM preview hides the rest locally
const shownTokens = computed(() => {
  if (!props.isGm || !preview.value) return props.tokens
  const { cols, rows } = props.map
  const seen = props.lighting.enabled ? decodeFog(props.vision, cols, rows) : null
  const fogBits = props.fog.enabled ? decodeFog(fogRevealed.value, cols, rows) : null
  return props.tokens.filter(t => t.kind === 'pc' || t.ownerId || (!t.hidden &&
    (!fogBits || isAreaRevealed(fogBits, cols, t.x, t.y, sizeOf(t))) && (!seen || isAreaRevealed(seen, cols, t.x, t.y, sizeOf(t)))))
})
const canWalk = t => props.canMove(t) && !t.down && (props.isGm || !t.locked)
const walkToken = computed(() => shownTokens.value.find(t => t.id === props.selectedId))
const validPlacementHover = computed(() => placementHover.value &&
  canPlaceToken(props.map, shownTokens.value, placementHover.value))
const validPlacementSelection = computed(() => placementSelection.value &&
  canPlaceToken(props.map, shownTokens.value, placementSelection.value))
const placementDisplayCell = computed(() => placementSelection.value ?? placementHover.value)
const validPlacementDisplay = computed(() => placementSelection.value ? validPlacementSelection.value : validPlacementHover.value)
const placementGridPath = computed(() => {
  if (!props.placing) return ''
  const paths = []
  for (let y = 0; y < props.map.rows; y++) {
    let start = -1
    for (let x = 0; x <= props.map.cols; x++) {
      if (canPlaceToken(props.map, shownTokens.value, { x, y })) {
        if (start < 0) start = x
      } else if (start >= 0) {
        paths.push(`M${start + .025} ${y + .06}h${x - start - .05}v.88h-${x - start - .05}z`)
        start = -1
      }
    }
  }
  return paths.join('')
})
watch([() => props.placing?.id, () => props.placingPoint], ([id, placingPoint]) => {
  placementHover.value = null
  placementSelection.value = null
  if (!id && !placingPoint) return
  if (selectingArea.value) cancelAreaSelection()
  panTool.value = false
  fogMode.value = null
  terrainMode.value = null
  wallMode.value = null
  wallStart.value = null
})
const walkPreviewEnabled = computed(() => walkToken.value && canWalk(walkToken.value) && props.walkAllowance > 0 &&
  !(props.aiming || props.placing || panTool.value || fogMode.value || wallMode.value || terrainMode.value || selectingArea.value))
const reachable = computed(() => {
  if (!walkPreviewEnabled.value) return new Map()
  const token = walkToken.value
  return reachableCells(token, props.walkAllowance, walkRules({ map: props.map, walls: props.walls, tokens: shownTokens.value, token }),
    step => walkStepCost(props.map, token, step))
})
const previewStep = computed(() => {
  const target = walkTarget.value ?? hoverCell.value
  return target ? reachable.value.get(cellKey(target.x, target.y)) : null
})
const previewRoute = computed(() => routeTo(previewStep.value))
const previewCost = computed(() => previewStep.value?.distance ?? 0)
const routePoints = computed(() => {
  if (!walkToken.value) return ''
  const center = sizeOf(walkToken.value) / 2
  return [walkToken.value, ...previewRoute.value].map(({ x, y }) => `${x + center},${y + center}`).join(' ')
})
watch([() => walkToken.value?.id, () => walkToken.value?.x, () => walkToken.value?.y, walkPreviewEnabled], () => {
  walkTarget.value = null
  hoverCell.value = null
})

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
  const px = cell.value * sizeOf(t)
  return { width: `${px}px`, height: `${px}px`, fontSize: `${Math.min(2, sizeOf(t))}em`, transform: `translate(${t.x * cell.value}px, ${t.y * cell.value}px)` }
}

function cellFromEvent (e) {
  const board = boardRef.value
  const rect = board.getBoundingClientRect()
  return {
    x: Math.min(props.map.cols - 1, Math.max(0, Math.floor((e.clientX - rect.left - board.clientLeft) / cell.value))),
    y: Math.min(props.map.rows - 1, Math.max(0, Math.floor((e.clientY - rect.top - board.clientTop) / cell.value)))
  }
}

function onPointerDown (e, t) {
  if (e.button !== 0 || fogMode.value || props.placing) return
  if (props.placingPoint) {
    emit('place-point', cellFromEvent(e))
    return
  }
  if (props.aiming) {
    if (props.areaMode) emit('area-center', cellFromEvent(e))
    else if (props.eligibleTargets.has(t.id)) emit('target', t.id)
    return
  }
  // clicking another token while one of mine is selected = choose target
  if (props.selectedId && props.selectedId !== t.id && !props.canMove(t)) {
    emit('target', t.id)
    return
  }
  emit('select', t.id)
}

function zoomSize (direction, step) {
  const change = cell.value < 8 ? Math.max(.25, cell.value / 4) : step
  return Math.min(96, Math.max(MIN_CELL, cell.value + direction * change))
}

// once the user zooms by hand, resizing the window no longer re-fits the map
let userZoomed = false

function zoomBy (direction) {
  userZoomed = true
  cell.value = zoomSize(direction, 6)
}

async function onZoom (e) {
  if (!e.deltaY || isPanning.value) return
  const size = zoomSize(e.deltaY < 0 ? 1 : -1, 4)
  if (size === cell.value) return
  userZoomed = true

  const board = mapSurface.value
  const wrap = mapWrap.value
  const before = board.getBoundingClientRect()
  const x = (e.clientX - before.left - board.clientLeft) / cell.value
  const y = (e.clientY - before.top - board.clientTop) / cell.value
  cell.value = size
  await nextTick()
  if (mapWrap.value !== wrap) return
  const after = board.getBoundingClientRect()
  wrap.scrollLeft += after.left + board.clientLeft + x * size - e.clientX
  wrap.scrollTop += after.top + board.clientTop + y * size - e.clientY
}

function fitMap () {
  if (!mapWrap.value) return
  userZoomed = false
  const { clientWidth, clientHeight } = mapWrap.value
  cell.value = Math.min(96, Math.max(MIN_CELL, Math.floor(4 * Math.min(
    (clientWidth - 54) / surfaceSize.value.cols, (clientHeight - 78) / surfaceSize.value.rows
  )) / 4))
}

function selectTerrain (kind) {
  terrainMode.value = kind
  if (!kind) return
  panTool.value = false
  fogMode.value = null
  wallMode.value = null
  wallStart.value = null
}

const terrainPaths = Object.fromEntries(Object.entries(TERRAIN).map(([kind, tile]) => [kind, new Path2D(tile.shape)]))
function drawTerrain (draft) {
  const canvas = terrainRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  const tiles = { ...props.map.terrain }
  if (draft) {
    for (const key of draft.cells.keys()) {
      if (draft.kind === null) delete tiles[key]
      else tiles[key] = draft.kind
    }
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const [key, kind] of Object.entries(tiles)) {
    const tile = TERRAIN[kind]
    const blocked = kind === 'blocked'
    if (!tile || (blocked && asPlayer.value)) continue
    const [x, y] = key.split(',').map(Number)
    ctx.fillStyle = tile.color
    ctx.globalAlpha = blocked ? 0.22 : 0.28
    ctx.fillRect(x * TERRAIN_PIXELS, y * TERRAIN_PIXELS, TERRAIN_PIXELS, TERRAIN_PIXELS)
    ctx.save()
    ctx.translate(x * TERRAIN_PIXELS, y * TERRAIN_PIXELS)
    ctx.scale(TERRAIN_PIXELS / 24, TERRAIN_PIXELS / 24)
    ctx.fillStyle = blocked ? '#ff9189' : tile.color
    ctx.globalAlpha = 0.9
    ctx.fill(terrainPaths[kind])
    ctx.restore()
  }
}

// ---------- fog of war ----------
function toggleFogMode (mode) {
  fogMode.value = fogMode.value === mode ? null : mode
  if (fogMode.value) panTool.value = false
}

function cycleBrush () {
  brush.value = brush.value >= 5 ? 1 : brush.value + 2
}

function drawFog () {
  const cv = fogRef.value
  if (!cv || !props.fog.enabled) return
  const ctx = cv.getContext('2d')
  const { cols, rows } = props.map
  const bits = decodeFog(fogRevealed.value, cols, rows)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.fillStyle = asPlayer.value ? '#080605' : 'rgba(0, 0, 0, 0.45)'
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let revealed = getCell(bits, cols, x, y) === 1
      if (paint?.cells.has(`${x},${y}`)) revealed = paint.reveal
      if (!revealed) ctx.fillRect(x, y, 1, 1)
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
  const seen = decodeFog(props.vision, cols, rows)
  const fogBits = props.fog.enabled ? decodeFog(fogRevealed.value, cols, rows) : null
  ctx.fillStyle = asPlayer.value ? 'rgba(4, 3, 8, 0.78)' : 'rgba(30, 10, 60, 0.28)'
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (getCell(seen, cols, x, y)) continue
      // unexplored fog is already drawn opaque by the fog layer
      if (asPlayer.value && fogBits && !getCell(fogBits, cols, x, y)) continue
    ctx.fillRect(x, y, 1, 1)
    }
  }
}

function toggleWallMode (mode) {
  wallMode.value = wallMode.value === mode ? null : mode
  wallStart.value = null
  if (wallMode.value) {
    fogMode.value = null
    terrainMode.value = null
    panTool.value = false
  }
}

function vertexFromEvent (e) {
  const board = boardRef.value
  const rect = board.getBoundingClientRect()
  return {
    x: Math.min(props.map.cols, Math.max(0, Math.round((e.clientX - rect.left - board.clientLeft) / cell.value))),
    y: Math.min(props.map.rows, Math.max(0, Math.round((e.clientY - rect.top - board.clientTop) / cell.value)))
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
  if (areaDrag.value?.id === e.pointerId) {
    const pointer = surfaceCell(e)
    previewArea(pointer.x - areaDrag.value.offsetX, pointer.y - areaDrag.value.offsetY, areaDraft.value.cols, areaDraft.value.rows)
    return
  }
  if (pan?.id === e.pointerId) {
    const dx = e.clientX - pan.x
    const dy = e.clientY - pan.y
    if (!isPanning.value && Math.hypot(dx, dy) < 4) return
    isPanning.value = true
    skipBoardClick = true
    mapWrap.value.scrollLeft = pan.left - dx
    mapWrap.value.scrollTop = pan.top - dy
    return
  }
  wallHover.value = wallMode.value && wallMode.value !== 'erase' ? vertexFromEvent(e) : null
}

function togglePanTool () {
  panTool.value = !panTool.value
  if (!panTool.value) return
  fogMode.value = null
  terrainMode.value = null
  wallMode.value = null
  wallStart.value = null
}

function startPan (e, placeArea = false) {
  const wrap = mapWrap.value
  if (!placeArea && wrap.scrollWidth <= wrap.clientWidth && wrap.scrollHeight <= wrap.clientHeight) return
  pan = { id: e.pointerId, x: e.clientX, y: e.clientY, left: wrap.scrollLeft, top: wrap.scrollTop, placeArea }
  e.currentTarget.setPointerCapture(e.pointerId)
}

function onSurfacePointerDown (e) {
  if (!e.isPrimary || e.button !== 0) return
  if (!selectingArea.value) {
    startPan(e)
    return
  }
  const start = surfaceCell(e)
  const { originX, originY, cols, rows } = areaDraft.value
  const inside = start.x >= originX && start.x < originX + cols && start.y >= originY && start.y < originY + rows
  if (!inside) {
    startPan(e, true)
    return
  }
  areaDrag.value = { id: e.pointerId, offsetX: start.x - areaDraft.value.originX, offsetY: start.y - areaDraft.value.originY }
  e.currentTarget.setPointerCapture(e.pointerId)
}

function onSurfacePointerUp (e) {
  if (boardTap?.id === e.pointerId) {
    const tap = boardTap
    boardTap = null
    if (!isPanning.value && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 5) onBoardTap(e)
  }
  if (selectingArea.value && pan?.id === e.pointerId && pan.placeArea && !isPanning.value) {
    const point = surfaceCell(e)
    const { cols, rows } = areaDraft.value
    previewArea(point.x - Math.floor(cols / 2), point.y - Math.floor(rows / 2), cols, rows)
  }
  if (areaDrag.value?.id === e.pointerId) areaDrag.value = null
  endPan(e)
}

function onSurfacePointerCancel (e) {
  if (boardTap?.id === e.pointerId) boardTap = null
  if (areaDrag.value?.id === e.pointerId) areaDrag.value = null
  endPan(e)
}

function surfaceCell (e) {
  const surface = mapSurface.value
  const rect = surface.getBoundingClientRect()
  const { cols, rows } = artworkSize.value
  return {
    x: Math.min(cols - 1, Math.max(0, Math.floor((e.clientX - rect.left - surface.clientLeft) / cell.value))),
    y: Math.min(rows - 1, Math.max(0, Math.floor((e.clientY - rect.top - surface.clientTop) / cell.value)))
  }
}

function previewArea (x, y, width, height) {
  const art = artworkSize.value
  const limits = mapGridLimits({ ...props.map, areaLocked: true })
  const cols = Math.min(limits.cols, Math.max(6, width))
  const rows = Math.min(limits.rows, Math.max(6, height))
  areaDraft.value = {
    cols, rows,
    originX: Math.min(art.cols - cols, Math.max(0, x)),
    originY: Math.min(art.rows - rows, Math.max(0, y))
  }
}

function beginAreaSelection (size) {
  if (!props.isGm || !artworkSize.value) return
  const art = artworkSize.value
  const { cols, rows } = size ?? (props.map.areaLocked ? props.map : { cols: 24, rows: 16 })
  const centerX = props.map.areaLocked ? origin.value.x + props.map.cols / 2 : art.cols / 2
  const centerY = props.map.areaLocked ? origin.value.y + props.map.rows / 2 : art.rows / 2
  previewArea(Math.floor(centerX - cols / 2), Math.floor(centerY - rows / 2), cols, rows)
  selectingArea.value = true
  nextTick(fitMap)
}

defineExpose({ beginAreaSelection })

function cancelAreaSelection () {
  selectingArea.value = false
  areaDraft.value = null
  areaDrag.value = null
  pan = null
  isPanning.value = false
  nextTick(fitMap)
}

function confirmArea () {
  if (!props.isGm || !areaDraft.value || areaDrag.value) return
  emit('play-area', areaDraft.value)
  cancelAreaSelection()
}

function endPan (e) {
  if (pan?.id !== e.pointerId) return
  pan = null
  isPanning.value = false
}

function onBoardTap (event) {
  if (props.placingPoint) {
    emit('place-point', cellFromEvent(event))
    return
  }
  if (props.aiming) {
    if (props.areaMode) emit('area-center', cellFromEvent(event))
    return
  }
  if (!skipBoardClick && !panTool.value && !fogMode.value && !wallMode.value && !terrainMode.value && !props.walking) {
    const target = cellFromEvent(event)
    if (props.placing) {
      if (!props.placingBusy && canPlaceToken(props.map, shownTokens.value, target)) placementSelection.value = target
    }
    else if (reachable.value.has(cellKey(target.x, target.y))) walkTarget.value = target
    else if (walkTarget.value) walkTarget.value = null
    else if (!walkPreviewEnabled.value) emit('clear')
  }
  skipBoardClick = false
}

function hoverBoardCell (event) {
  if (props.areaMode && !isPanning.value) emit('area-hover', cellFromEvent(event))
  if (props.placing && !isPanning.value) placementHover.value = cellFromEvent(event)
  if (!isPanning.value && walkPreviewEnabled.value && !walkTarget.value) hoverCell.value = cellFromEvent(event)
}

function clearBoardHover () {
  if (props.areaMode) emit('area-hover', null)
  hoverCell.value = null
  placementHover.value = null
}

function confirmPlacement () {
  if (props.placing && !props.placingBusy && validPlacementSelection.value) {
    emit('place-character', placementSelection.value)
  }
}

function confirmRoute () {
  if (props.walking || !walkTarget.value || !previewRoute.value.length) return
  const { id, x, y } = walkToken.value
  emit('walk', { id, from: { x, y }, path: previewRoute.value })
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
    emit('cancel-point')
    if (props.aiming) emit('cancel-aim')
    if (props.placing) emit('cancel-place')
    walkTarget.value = null
    hoverCell.value = null
    if (selectingArea.value) cancelAreaSelection()
    panTool.value = false
    if (terrainMode.value) terrainMode.value = null
    if (wallStart.value) wallStart.value = null
    else wallMode.value = null
  }
}

function onBoardPointerDown (e) {
  if (e.button !== 0 || !e.isPrimary) return
  skipBoardClick = false
  if (wallMode.value && props.isGm) {
    if (wallMode.value !== 'erase') onWallPointerDown(e)
    return
  }
  if ((!fogMode.value && !terrainMode.value) || !props.isGm) {
    boardTap = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    startPan(e)
    return
  }
  const el = boardRef.value
  el.setPointerCapture(e.pointerId)
  const paintingTerrain = Boolean(terrainMode.value)
  const eraseBlocked = terrainMode.value === 'erase-blocked'
  const kind = eraseBlocked || terrainMode.value === 'erase' ? null : terrainMode.value
  const current = { kind, reveal: fogMode.value === 'reveal', cells: new Map(), done: false }
  if (!paintingTerrain) paint = current
  const r = Math.floor(brush.value / 2)
  const add = ev => {
    const c = cellFromEvent(ev)
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = c.x + dx
        const y = c.y + dy
        if (x < 0 || y < 0 || x >= props.map.cols || y >= props.map.rows) continue
        const key = `${x},${y}`
        if (eraseBlocked && props.map.terrain?.[key] !== 'blocked') continue
        current.cells.set(key, [x, y])
      }
    }
    if (paintingTerrain) drawTerrain(current)
    else drawFog()
  }
  const up = ev => {
    el.removeEventListener('pointermove', add)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    if (paintingTerrain) {
      if (ev.type !== 'pointercancel' && current.cells.size) emit('terrain', { kind: current.kind, cells: [...current.cells.values()] })
      drawTerrain()
      return
    }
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

watch(fogRevealed, () => {
  if (paint?.done) paint = null
  drawFog()
})
watch([() => props.fog.enabled, () => props.isGm, () => props.map.cols, () => props.map.rows, cell, asPlayer], () => nextTick(drawFog))
watch(() => props.fog.enabled, on => { if (!on) fogMode.value = null })
watch([() => props.vision, () => props.lighting.enabled, fogRevealed, () => props.fog.enabled,
  () => props.map.cols, () => props.map.rows, cell, asPlayer], () => nextTick(drawVision))
watch(fogMode, m => { if (m) { wallMode.value = null; terrainMode.value = null } })
watch([() => props.map.terrain, () => props.map.cols, () => props.map.rows, asPlayer], () => nextTick(() => drawTerrain()))
watch(artworkSize, artwork => {
  if (selectingArea.value) cancelAreaSelection()
  if (artwork) nextTick(fitMap)
})
watch([() => props.map.areaLocked, () => props.map.cols, () => props.map.rows, () => props.map.originX, () => props.map.originY], () => {
  if (croppedArea.value) nextTick(fitMap)
})
watch(() => props.isGm, gm => {
  if (gm) return
  if (selectingArea.value) cancelAreaSelection()
  wallMode.value = null
  terrainMode.value = null
  preview.value = false
})
function autoFrame () {
  if (croppedArea.value || artworkSize.value) fitMap()
}

// the map area changes size while drawers open/close and the window resizes
let resizeObserver = null
let lastWrapSize = ''
onMounted(() => {
  autoFrame()
  drawTerrain()
  drawFog()
  drawVision()
  window.addEventListener('keydown', onKey)
  resizeObserver = new ResizeObserver(() => {
    const wrap = mapWrap.value
    if (!wrap) return
    const size = `${wrap.clientWidth}x${wrap.clientHeight}`
    if (size === lastWrapSize) return
    lastWrapSize = size
    if (!userZoomed && !selectingArea.value && !isPanning.value) autoFrame()
  })
  resizeObserver.observe(mapWrap.value)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
.map-frame {
  position: relative;
  width: 100%;
  height: 100%;
}
.map-wrap {
  position: relative;
  display: flex;
  overflow: auto;
  width: 100%;
  height: 100%;
  padding: clamp(12px, 2vw, 24px);
}
// auto margins centre the map both ways and still let a larger-than-view map scroll to every edge
.map-surface {
  position: relative;
  flex: none;
  box-sizing: content-box;
  margin: auto;
  border: 2px solid var(--dawn-line);
  border-radius: 6px;
  background-repeat: no-repeat;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  user-select: none;
  touch-action: none;
  cursor: grab;
  &.panning { cursor: grabbing; }
  &.selecting-area { cursor: grab; }
  &.selecting-area.panning { cursor: grabbing; }
  &.cropped-area { overflow: hidden; }
}
.area-preview {
  position: absolute;
  pointer-events: none;
  border: 2px solid #f3c46f;
  background: #e9ae4629;
  box-shadow: 0 0 0 2px #17110d99;
}
.board {
  position: absolute;
  box-shadow: inset 0 0 0 1px #e5b46b80;
  &.painting { cursor: crosshair; }
  &.panning { cursor: grabbing; }
  &.choosing-cell:not(.panning) { cursor: crosshair; }
  &.invalid-placement:not(.panning) { cursor: not-allowed; }
  &.placing-token .token, &.placing-token .wall-hit { pointer-events: none; }
  &.painting .token, &.pan-tool .token, &.pan-tool .wall-hit, &.terrain-painting .wall-hit { pointer-events: none; }
}
.terrain-layer, .fog-layer {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  width: 100%;
  height: 100%;
  z-index: 0;
}
.fog-layer { image-rendering: pixelated; }
.terrain-swatch { display: block; width: 15px; height: 15px; border-radius: 3px; }
.vision-layer { filter: blur(4px); }
.walk-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.scene-point { position: absolute; transform: translate(-50%, -50%); z-index: 3; }
.placement-cells { fill: #54d49a39; }
.placement-hover { fill: #ffda6555; stroke: #ffde82; stroke-width: .07; }
.placement-selected { fill: #75dff47a; stroke: #bcf6ff; stroke-width: .1; }
.placement-ghost { opacity: .48; pointer-events: none; z-index: 3; }
.placement-hover-invalid { fill: #b52f3c55; stroke: #ff848e; }
.walk-cell { fill: #3ac8e544; stroke: #7ce5f0af; stroke-width: .035; }
.walk-path { fill: none; stroke: #fff0a3; stroke-width: .12; stroke-linecap: round; stroke-linejoin: round; }
.walk-destination { fill: #ffd87136; stroke: #ffde82; stroke-width: .07; }
.attack-cell { fill: #e46e493a; stroke: #ffad788f; stroke-width: .035; }
.skill-effect-cell { fill: #d74e9d88; stroke: #ffb0e4; stroke-width: .075; }
.walk-confirm {
  position: absolute;
  z-index: 22;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  width: max-content;
  max-width: calc(100% - 24px);
  padding: 6px 8px;
}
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
.door-lock { transform: translate(-8px, -8px); pointer-events: none; }
.vertex { fill: #f6c46a; stroke: #000; stroke-width: 1.5; }
.token {
  position: absolute;
  top: 0;
  left: 0;
  padding: 3px;
  transition: transform 0.18s ease;
  touch-action: none;
  z-index: 1;
  &.mine { cursor: pointer; }
  &.down .token-face, &.down .token-profile { filter: grayscale(1) brightness(0.5); }
  &.hidden { opacity: 0.55; }
  &.selected .token-face { box-shadow: 0 0 0 3px #f6c46a, 0 0 14px #f6c46a; }
  &.target .token-face { box-shadow: 0 0 0 3px #ff5252, 0 0 16px #ff5252; }
  &.attack-eligible { cursor: crosshair; }
  &.attack-eligible .token-face, &.attack-eligible .token-profile { outline: 2px solid #ffac6a; }
  &.attack-eligible.target .token-face, &.attack-eligible.target .token-profile { outline-color: #ff5252; }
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
.token-base {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 88%;
  height: 36%;
  box-shadow: inset 0 -3px #0006, 0 2px 4px #0009;
}
.token-profile {
  position: absolute;
  bottom: 39%;
  left: 50%;
  width: 74%;
  aspect-ratio: 1;
  transform: translateX(-50%);
  display: grid;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--token-color);
  border-radius: 3px;
  background: #23180f;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 2px 4px #000a;
}
.cropped-area .top-cell .token-profile { bottom: 26%; }
.token-profile img { width: 100%; height: 100%; display: block; object-fit: cover; }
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
.map-controls {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  padding: 4px;
  text-align: center;
}
.map-controls > .q-btn { min-height: 30px; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>

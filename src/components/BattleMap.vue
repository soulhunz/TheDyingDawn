<template>
  <div class="map-wrap" @wheel.ctrl.prevent="onZoom">
    <div
      ref="boardRef" class="board"
      :style="{
        width: `${map.cols * cell}px`, height: `${map.rows * cell}px`,
        backgroundColor: theme.bg,
        backgroundImage: `linear-gradient(${theme.grid} 1px, transparent 1px), linear-gradient(90deg, ${theme.grid} 1px, transparent 1px)`,
        backgroundSize: `${cell}px ${cell}px`
      }"
      @click.self="$emit('clear')"
    >
      <div
        v-for="t in tokens" :key="t.id"
        class="token"
        :class="{
          selected: t.id === selectedId, target: t.id === targetId, current: t.id === currentId,
          down: t.down, hidden: t.hidden, mine: canMove(t), dragging: drag?.id === t.id
        }"
        :style="tokenStyle(t)"
        @pointerdown="onPointerDown($event, t)"
        @contextmenu.prevent="$emit('target', t.id)"
      >
        <div class="token-face" :style="{ background: t.color }">
          <span>{{ initials(t.name) }}</span>
        </div>
        <div class="hp-bar"><div :style="{ width: `${Math.round((t.hp / t.maxHp) * 100)}%`, background: hpColor(t) }" /></div>
        <div class="token-name">{{ t.name }}</div>
        <q-icon v-if="t.hidden" name="visibility_off" class="hidden-icon" size="14px" />
        <q-tooltip anchor="top middle" self="bottom middle" :delay="400">
          {{ t.name }} · HP {{ t.hp }}/{{ t.maxHp }} · AC {{ t.ac }}
          <span v-if="t.conditions?.length"><br>{{ t.conditions.join(', ') }}</span>
        </q-tooltip>
      </div>
    </div>
    <div class="zoom-ctl dawn-panel">
      <q-btn flat dense round icon="remove" size="sm" @click="cell = Math.max(24, cell - 6)" />
      <q-btn flat dense round icon="add" size="sm" @click="cell = Math.min(96, cell + 6)" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { MAP_THEMES, initialOf } from '@/game/rules.js'

const props = defineProps({
  map: { type: Object, required: true },
  tokens: { type: Array, required: true },
  selectedId: { type: String, default: null },
  targetId: { type: String, default: null },
  currentId: { type: String, default: null },
  canMove: { type: Function, required: true }
})
const emit = defineEmits(['select', 'target', 'move', 'clear'])

const boardRef = ref(null)
const cell = ref(48)
const drag = ref(null)

const theme = computed(() => MAP_THEMES[props.map.theme] ?? MAP_THEMES.dungeon)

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
  return { width: `${cell.value}px`, height: `${cell.value}px`, transform: `translate(${pos.x * cell.value}px, ${pos.y * cell.value}px)` }
}

function cellFromEvent (e) {
  const rect = boardRef.value.getBoundingClientRect()
  return {
    x: Math.min(props.map.cols - 1, Math.max(0, Math.floor((e.clientX - rect.left) / cell.value))),
    y: Math.min(props.map.rows - 1, Math.max(0, Math.floor((e.clientY - rect.top) / cell.value)))
  }
}

function onPointerDown (e, t) {
  if (e.button !== 0) return
  // clicking another token while one of mine is selected = choose target
  if (props.selectedId && props.selectedId !== t.id && !props.canMove(t)) {
    emit('target', t.id)
    return
  }
  emit('select', t.id)
  if (!props.canMove(t)) return
  const el = e.currentTarget
  el.setPointerCapture(e.pointerId)
  drag.value = { id: t.id, x: t.x, y: t.y, moved: false }
  const move = ev => {
    const c = cellFromEvent(ev)
    if (c.x !== drag.value.x || c.y !== drag.value.y) drag.value = { ...drag.value, ...c, moved: true }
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
}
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
.zoom-ctl { position: sticky; float: right; bottom: 8px; right: 8px; padding: 2px; z-index: 10; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>

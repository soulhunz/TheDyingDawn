<template>
  <div class="dice-tray">
    <div :id="BOX_ID" class="dice3d" />
    <transition-group name="roll" tag="div" class="tray-rolls">
      <div v-for="r in rolls" :key="r.id" class="tray-roll">
        <div class="tray-head">
          <b>{{ r.from }}</b><span v-if="r.label" class="text-dim"> · {{ r.label }}</span>
          <q-spinner-dots v-if="!r.settled && !r.faces.length" size="14px" color="amber-5" class="q-ml-xs" />
        </div>
        <div v-if="r.faces.length" class="row no-wrap items-end justify-center q-gutter-x-xs">
          <div
            v-for="(f, i) in r.faces" :key="i" class="tray-die" :class="{ tumbling: !r.settled }"
            :style="{ '--spin': `${f.spin}deg`, '--from': `${f.from}px`, animationDelay: `${i * 45}ms` }"
          >
            <DieFace :sides="f.sides" :value="r.settled ? f.value : f.shown" :kept="f.kept" :settled="r.settled" :size="52" label />
          </div>
        </div>
        <div v-if="r.settled" class="tray-total">
          <span v-for="t in r.totals" :key="t.label" class="q-mx-sm">
            <span class="text-caption text-dim">{{ t.label }}</span> <b :class="t.cls">{{ t.value }}</b>
          </span>
        </div>
      </div>
    </transition-group>

    <Teleport v-if="toolRail" :to="toolRail">
        <div class="dice-dock" role="group" aria-label="ทอยลูกเต๋า">
          <button
            v-for="s in DOCK_DICE" :key="s" type="button" class="dock-die" @click="roll(`1d${s}`)"
          >
            <DieFace :sides="s" :value="s" :size="34" />
            <q-tooltip>ทอย d{{ s }}{{ secret ? ' (ลับ)' : '' }}</q-tooltip>
          </button>
          <q-btn dense unelevated no-caps size="sm" color="green-9" label="ได้เปรียบ" @click="roll('2d20kh1')">
            <q-tooltip>ทอย d20 สองลูก เอาลูกที่สูงกว่า</q-tooltip>
          </q-btn>
          <q-btn dense unelevated no-caps size="sm" color="red-9" label="เสียเปรียบ" @click="roll('2d20kl1')">
            <q-tooltip>ทอย d20 สองลูก เอาลูกที่ต่ำกว่า</q-tooltip>
          </q-btn>
          <q-separator dark spaced />
          <q-btn flat dense round size="sm" :icon="secret ? 'visibility_off' : 'visibility'" :color="secret ? 'purple-4' : 'grey-5'" @click="secret = !secret">
            <q-tooltip>{{ secret ? 'ทอยลับ: เห็นเฉพาะคุณกับ GM' : 'ทอยเปิดเผย (กดเพื่อทอยลับ)' }}</q-tooltip>
          </q-btn>
          <q-btn flat dense no-caps size="sm" class="mode-btn" :icon="MODES[mode].icon" :label="MODES[mode].short" :color="MODES[mode].color" @click="cycleMode">
            <q-tooltip>{{ MODES[mode].tip }} (กดเพื่อสลับ)</q-tooltip>
          </q-btn>
        </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import DieFace from '@/components/DieFace.vue'
import { diceNotation } from '@/game/dice3d.js'

const props = defineProps({
  log: { type: Array, required: true },
  toolRail: { type: Object, default: null }
})
const emit = defineEmits(['roll'])

const DOCK_DICE = [4, 6, 8, 10, 12, 20, 100]
const PREF_KEY = 'dawn.diceAnimation'
const secret = ref(false)

function roll (expr) {
  emit('roll', { expr, secret: secret.value })
}
const MAX_ROLLS = 3
const TUMBLE_MS = 850
const SHOW_MS = 3200
const THROW_TIMEOUT_MS = 6000
const MAX_QUEUED = 2
const BOX_ID = 'dawn-dice3d'

const MODES = {
  '3d': { icon: 'casino', short: '3D', color: 'amber-5', tip: 'เต๋า 3 มิติแบบมีฟิสิกส์' },
  '2d': { icon: 'animation', short: '2D', color: 'amber-3', tip: 'แอนิเมชันเต๋า 2 มิติ' },
  off: { icon: 'block', short: 'ปิด', color: 'grey-6', tip: 'ปิดแอนิเมชันเต๋า' }
}
const MODE_ORDER = ['3d', '2d', 'off']

function storedMode () {
  const v = localStorage.getItem(PREF_KEY)
  if (v === 'off' || v === '2d') return v
  return '3d'
}

const mode = ref(storedMode())
const rolls = ref([])
const seen = new Set()
const timers = new Set()

function cycleMode () {
  mode.value = MODE_ORDER[(MODE_ORDER.indexOf(mode.value) + 1) % MODE_ORDER.length]
  localStorage.setItem(PREF_KEY, mode.value)
  if (mode.value !== '3d') clearBox()
  if (mode.value === 'off') rolls.value = []
}

let boxPromise = null
let box = null
let disposed = false
let box3dFailed = false
let queued = 0
let chain = Promise.resolve()
let throwSeq = 0

function webglAvailable () {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

function ensureBox () {
  boxPromise ??= (async () => {
    if (!webglAvailable()) throw new Error('WebGL unavailable')
    const { default: DiceBox } = await import('@3d-dice/dice-box-threejs')
    if (disposed) throw new Error('disposed')
    const b = new DiceBox(`#${BOX_ID}`, {
      sounds: false,
      shadows: true,
      theme_surface: 'green-felt',
      theme_customColorset: {
        name: 'dawn',
        foreground: '#f6c46a',
        background: '#3a1f10',
        outline: '#000000',
        texture: 'none',
        material: 'glass'
      },
      light_intensity: 0.9,
      gravity_multiplier: 400,
      baseScale: 90,
      strength: 1.4
    })
    await b.initialize()
    box = b
    return b
  })().catch(err => {
    console.warn('[dice3d] falling back to 2D:', err?.message ?? err)
    box3dFailed = true
    return null
  })
  return boxPromise
}

function clearBox () {
  try { box?.clearDice() } catch { /* scene already torn down */ }
}

function fitBox (b) {
  const el = b.container
  const canvas = b.renderer?.domElement
  if (el && canvas && (canvas.width !== el.clientWidth || canvas.height !== el.clientHeight)) {
    b.setDimensions({ x: el.clientWidth, y: el.clientHeight })
  }
}

const wait = ms => new Promise(resolve => later(resolve, ms))

function later (fn, ms) {
  const t = setTimeout(() => { timers.delete(t); fn() }, ms)
  timers.add(t)
}

function totalsOf (e) {
  const c = e.card
  if (!c) return [{ label: 'รวม', value: e.total, cls: natClass(e.nat) }]
  const out = []
  if (c.roll) out.push({ label: c.kind === 'check' ? c.title : 'โจมตี', value: c.roll.total, cls: natClass(c.roll.nat) })
  if (c.damage) out.push({ label: 'ดาเมจ', value: c.damage.total, cls: 'dmg' })
  if (c.amount) out.push({ label: 'รักษา', value: `+${c.amount.total}`, cls: 'heal' })
  return out
}
const natClass = nat => (nat === 20 ? 'crit' : nat === 1 ? 'fumble' : '')

function addRoll (e, faces, settled) {
  const roll = {
    id: e.id,
    from: e.card?.actor ?? e.from,
    label: e.card?.title ?? e.label,
    totals: totalsOf(e),
    settled,
    faces
  }
  rolls.value = [...rolls.value, roll].slice(-MAX_ROLLS)
  return rolls.value.at(-1)
}

const dropRoll = id => { rolls.value = rolls.value.filter(r => r.id !== id) }

function play (e) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const notation = mode.value === '3d' && !box3dFailed && !reduced && queued < MAX_QUEUED ? diceNotation(e.dice) : null
  if (notation) play3d(e, notation)
  else play2d(e, reduced)
}

function play3d (e, notation) {
  const live = addRoll(e, [], false)
  queued++
  chain = chain.then(async () => {
    const b = await ensureBox()
    if (!b || disposed) throw new Error('no 3D box')
    fitBox(b)
    const seq = ++throwSeq
    await Promise.race([b.roll(notation), wait(THROW_TIMEOUT_MS)])
    live.settled = true
    later(() => {
      dropRoll(e.id)
      if (seq === throwSeq) clearBox()
    }, SHOW_MS)
  }).catch(() => {
    dropRoll(e.id)
    if (!disposed) play2d(e, false)
  }).finally(() => { queued-- })
}

function play2d (e, reduced) {
  const faces = e.dice.map(f => ({
    ...f,
    shown: f.value,
    spin: 360 + Math.floor(Math.random() * 360),
    from: -60 - Math.floor(Math.random() * 80)
  }))
  const live = addRoll(e, faces, Boolean(reduced))
  if (!reduced) {
    const shuffle = setInterval(() => {
      for (const f of live.faces) f.shown = 1 + Math.floor(Math.random() * f.sides)
    }, 70)
    later(() => { clearInterval(shuffle); live.settled = true }, TUMBLE_MS)
  }
  later(() => { rolls.value = rolls.value.filter(r => r.id !== e.id) }, SHOW_MS + (reduced ? 0 : TUMBLE_MS))
}

watch(() => props.log.at(-1)?.id, () => {
  const fresh = []
  for (let i = props.log.length - 1; i >= 0 && !seen.has(props.log[i].id); i--) fresh.unshift(props.log[i])
  for (const e of fresh) {
    seen.add(e.id)
    if (mode.value !== 'off' && e.dice?.length) play(e)
  }
})

// existing history (joining, reconnecting) is not replayed
onMounted(() => { for (const e of props.log) seen.add(e.id) })
onBeforeUnmount(() => {
  disposed = true
  for (const t of timers) clearTimeout(t)
  clearBox()
  try {
    box?.renderer?.dispose()
    box?.renderer?.forceContextLoss()
  } catch { /* already lost */ }
  box = null
})
</script>

<style scoped lang="scss">
.dice-tray {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
}
.dice3d {
  position: absolute;
  inset: 0;
  overflow: hidden;
  :deep(canvas) { display: block; }
}
.mode-btn { min-width: 44px; }
.tray-rolls {
  position: absolute;
  left: 50%;
  bottom: 56px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.tray-roll {
  padding: 6px 12px 8px;
  border-radius: 12px;
  background: rgba(10, 8, 6, 0.72);
  border: 1px solid rgba(246, 196, 106, 0.35);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
  text-align: center;
  max-width: 90vw;
  overflow: hidden;
}
.tray-head { font-size: 0.8rem; margin-bottom: 2px; }
.tray-total {
  margin-top: 4px;
  font-size: 1rem;
  b { font-size: 1.3rem; color: #f6c46a; }
  b.crit { color: #69f0ae; text-shadow: 0 0 8px #69f0ae; }
  b.fumble { color: #ff5252; }
  b.dmg { color: #ff8a65; }
  b.heal { color: #69f0ae; }
}
.tray-die.tumbling { animation: tumble 850ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
@keyframes tumble {
  0% { transform: translate(var(--from), -40px) rotate(var(--spin)) scale(0.6); opacity: 0; }
  20% { opacity: 1; }
  70% { transform: translate(6px, 4px) rotate(-12deg) scale(1.05); }
  100% { transform: translate(0, 0) rotate(0) scale(1); }
}
.roll-enter-active, .roll-leave-active { transition: opacity 0.35s, transform 0.35s; }
.roll-enter-from { opacity: 0; transform: translateY(12px); }
.roll-leave-to { opacity: 0; transform: translateY(-8px); }
.dice-dock {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  padding: 4px;
  border-top: 1px solid var(--dawn-line);
}
.dock-die {
  background: none;
  border: 0;
  padding: 2px;
  cursor: pointer;
  border-radius: 8px;
  transition: transform 0.12s, background 0.12s;
  &:hover { transform: translateY(-3px) rotate(-8deg); background: rgba(246, 196, 106, 0.12); }
  &:active { transform: scale(0.92); }
}
</style>

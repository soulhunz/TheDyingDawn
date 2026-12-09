<template>
  <div class="character-portrait" :class="{ 'character-portrait-head': mode === 'head', 'crop-interactive': canDrag }"
    @pointerdown="startDrag" @pointermove="moveCrop" @pointerup="stopDrag"
    @pointercancel="stopDrag" @lostpointercapture="stopDrag">
    <img v-if="url" ref="imageElement" :src="url" :alt="alt" :style="imageStyle" draggable="false">
    <q-icon v-else name="person" size="32px" aria-hidden="true" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  image: { type: Blob, default: null },
  mode: { type: String, default: 'full' },
  crop: { type: Object, default: null },
  alt: { type: String, default: '' },
  interactive: { type: Boolean, default: false }
})
const emit = defineEmits(['update:crop'])

const url = ref('')
const imageElement = ref(null)
const canDrag = computed(() => props.interactive && props.mode === 'head' && Boolean(url.value))
let drag = null
watch(() => props.image, (image, _, onCleanup) => {
  const nextUrl = image ? URL.createObjectURL(image) : ''
  url.value = nextUrl
  if (nextUrl) onCleanup(() => URL.revokeObjectURL(nextUrl))
}, { immediate: true })

const imageStyle = computed(() => {
  if (props.mode !== 'head') return undefined
  const { x = 50, y = 20, zoom = 1 } = props.crop ?? {}
  return { objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, transform: `scale(${zoom})` }
})

function startDrag(event) {
  const image = imageElement.value
  if (!canDrag.value || !event.isPrimary || event.button !== 0 || !image?.naturalWidth) return
  const { width, height } = event.currentTarget.getBoundingClientRect()
  if (!width || !height) return
  const { x, y, zoom } = props.crop
  const visibleSide = Math.min(image.naturalWidth, image.naturalHeight) / zoom
  drag = {
    id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y, zoom,
    horizontal: (image.naturalWidth - visibleSide) * width / visibleSide,
    vertical: (image.naturalHeight - visibleSide) * height / visibleSide
  }
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveCrop(event) {
  if (drag?.id !== event.pointerId || !canDrag.value) return
  const position = (start, delta, distance) => distance > 0
    ? Math.max(0, Math.min(100, start - 100 * delta / distance)) : start
  emit('update:crop', {
    x: position(drag.x, event.clientX - drag.startX, drag.horizontal),
    y: position(drag.y, event.clientY - drag.startY, drag.vertical),
    zoom: drag.zoom
  })
}

function stopDrag(event) {
  if (drag?.id === event.pointerId) drag = null
}
</script>

<style scoped>
.character-portrait { position: relative; display: grid; place-items: center; overflow: hidden; background: #13100d; color: var(--dawn-brass); }
.character-portrait img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.character-portrait-head img { object-fit: cover; }
.crop-interactive { cursor: grab; touch-action: none; user-select: none; }
.crop-interactive:active { cursor: grabbing; }
</style>

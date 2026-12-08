<template>
  <svg :width="size" :height="size" viewBox="0 0 100 100" class="die-face" :class="{ dropped: !kept, crit: isCrit, fumble: isFumble }">
    <rect v-if="sides === 6" x="10" y="10" width="80" height="80" rx="14" class="body" />
    <circle v-else-if="!SHAPES[sides]" cx="50" cy="50" r="44" class="body" />
    <polygon v-else :points="SHAPES[sides]" class="body" />
    <polyline v-if="sides === 20" points="50,3 26,62 74,62 50,3" class="facet" />
    <text x="50" :y="sides === 4 ? 70 : 52" text-anchor="middle" dominant-baseline="middle" :font-size="value >= 100 ? 26 : 34" class="num">{{ value }}</text>
    <text v-if="label" x="50" y="88" text-anchor="middle" font-size="13" class="label">d{{ sides }}</text>
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  sides: { type: Number, required: true },
  value: { type: [Number, String], required: true },
  kept: { type: Boolean, default: true },
  size: { type: Number, default: 40 },
  label: { type: Boolean, default: false },
  // only highlight crits/fumbles once the die has landed
  settled: { type: Boolean, default: true }
})

const SHAPES = {
  4: '50,6 95,90 5,90',
  8: '50,4 96,50 50,96 4,50',
  10: '50,4 94,42 50,96 6,42',
  12: '50,4 96,38 78,94 22,94 4,38',
  20: '50,3 93,27 93,73 50,97 7,73 7,27'
}

const isCrit = computed(() => props.settled && props.sides === 20 && props.kept && Number(props.value) === 20)
const isFumble = computed(() => props.settled && props.sides === 20 && props.kept && Number(props.value) === 1)
</script>

<style scoped>
.die-face { overflow: visible; }
.body { fill: #3b2516; stroke: #f6c46a; stroke-width: 4; stroke-linejoin: round; }
.facet { fill: none; stroke: rgba(246, 196, 106, 0.35); stroke-width: 2; }
.num { fill: #fff3d6; font-weight: 800; font-family: inherit; }
.label { fill: rgba(255, 243, 214, 0.6); }
.dropped { opacity: 0.35; }
.crit .body { fill: #145a32; stroke: #69f0ae; filter: drop-shadow(0 0 6px #69f0ae); }
.fumble .body { fill: #5a1414; stroke: #ff5252; filter: drop-shadow(0 0 6px #ff5252); }
</style>

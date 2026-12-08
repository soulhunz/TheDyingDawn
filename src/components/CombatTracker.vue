<template>
  <div class="row items-center no-wrap q-px-sm q-py-xs tracker">
    <template v-if="combat.active">
      <q-chip dense color="deep-orange-9" text-color="white" icon="mdi-sword-cross" class="q-mr-sm">รอบ {{ combat.round }}</q-chip>
      <div class="row no-wrap q-gutter-x-xs scroll-x col">
        <q-chip
          v-for="o in combat.order" :key="o.tokenId" dense clickable
          :outline="o.tokenId !== combat.currentTokenId"
          :color="o.tokenId === combat.currentTokenId ? 'primary' : 'grey-7'"
          :text-color="o.tokenId === combat.currentTokenId ? 'black' : 'white'"
          :class="{ 'text-strike': tokens[o.tokenId]?.down }"
          @click="$emit('select', o.tokenId)"
        >
          <q-avatar :style="{ background: tokens[o.tokenId]?.color }" text-color="white">{{ o.init }}</q-avatar>
          {{ tokens[o.tokenId]?.name }}
        </q-chip>
      </div>
      <q-chip v-if="settings?.enforceTurnMove" dense outline color="grey-5" icon="directions_walk" class="q-ml-sm">
        เดินแล้ว {{ combat.moveUsed ?? 0 }} ช่อง
      </q-chip>
      <q-btn v-if="canAdvance" dense unelevated color="primary" icon="skip_next" label="จบเทิร์น" no-caps class="q-ml-sm" @click="$emit('act', 'combat:next')" />
      <q-btn v-if="isGm" dense flat color="negative" icon="flag" class="q-ml-xs" @click="$emit('act', 'combat:end')"><q-tooltip>จบการต่อสู้</q-tooltip></q-btn>
    </template>
    <template v-else>
      <q-icon name="explore" class="q-mr-sm text-dim" />
      <span class="text-dim text-caption">โหมดสำรวจ</span>
      <q-space />
      <q-btn v-if="isGm" dense unelevated color="deep-orange-9" icon="mdi-sword-cross" label="เริ่มการต่อสู้ (ทอย Initiative)" no-caps @click="$emit('act', 'combat:start')" />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  combat: { type: Object, required: true },
  tokens: { type: Object, required: true },
  settings: { type: Object, default: null },
  isGm: { type: Boolean, default: false },
  me: { type: String, default: null }
})
defineEmits(['act', 'select'])

const canAdvance = computed(() => props.isGm || props.tokens[props.combat.currentTokenId]?.ownerId === props.me)
</script>

<style scoped>
.tracker { min-height: 44px; border-bottom: 1px solid var(--dawn-line); background: rgba(0, 0, 0, 0.25); }
.scroll-x { overflow-x: auto; }
</style>

<template>
  <div class="row items-center q-py-xs tracker">
    <template v-if="combat.active">
      <q-chip dense color="deep-orange-9" text-color="white" icon="dawn_blades" class="q-mr-sm">รอบ {{ combat.round }}</q-chip>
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
      <div v-if="tokens[combat.currentTokenId]" class="row items-center no-wrap" aria-live="polite">
        <q-chip dense outline color="grey-5" icon="directions_walk">เดินเหลือ {{ moveRemaining }} ช่อง</q-chip>
        <q-chip dense outline :color="combat.actionUsed ? 'grey-5' : 'primary'" icon="dawn_blades">
          Action เหลือ {{ combat.actionUsed ? 0 : 1 }}/1
        </q-chip>
      </div>
      <q-btn v-if="canAdvance" dense unelevated color="primary" icon="skip_next" label="จบเทิร์น" no-caps class="q-ml-sm" @click="$emit('act', 'combat:next')" />
      <q-btn v-if="isGm" dense flat color="negative" icon="flag" class="q-ml-xs" @click="$emit('act', 'combat:end')"><q-tooltip>จบการต่อสู้</q-tooltip></q-btn>
    </template>
    <template v-else>
      <q-icon name="explore" class="q-mr-sm text-dim" />
      <span class="text-dim text-caption">รอ GM เริ่มเล่น</span>
      <q-space />
      <q-btn v-if="isGm" dense outline color="primary" icon="dawn_blades" label="เริ่มเล่น" no-caps @click="$emit('act', 'combat:start')">
        <q-tooltip>เริ่มการต่อสู้และทอย Initiative</q-tooltip>
      </q-btn>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  combat: { type: Object, required: true },
  tokens: { type: Object, required: true },
  moveRemaining: { type: Number, default: 0 },
  isGm: { type: Boolean, default: false },
  me: { type: String, default: null }
})
defineEmits(['act', 'select'])

const canAdvance = computed(() => props.isGm || props.tokens[props.combat.currentTokenId]?.ownerId === props.me)
</script>

<style scoped>
.tracker {
  min-height: 46px;
  padding-inline: 14px;
  border-bottom: 1px solid var(--dawn-line);
  background: #1a1612;
}
.scroll-x { min-width: min(120px, 100%); overflow-x: auto; }
@media (max-width: 600px) {
  .tracker { padding-inline: 6px; }
}
</style>

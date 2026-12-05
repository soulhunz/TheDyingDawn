<template>
  <q-card v-if="token" flat class="dawn-panel">
    <q-card-section class="q-pb-sm">
      <div class="row items-center no-wrap">
        <q-avatar size="34px" :style="{ background: token.color }" text-color="white" class="q-mr-sm">{{ initialOf(token.name) }}</q-avatar>
        <div class="col ellipsis">
          <div class="text-subtitle1 text-weight-bold ellipsis">{{ token.name }}</div>
          <div class="text-caption text-dim">
            {{ KIND_TH[token.kind] }}<span v-if="token.rank"> · Rank {{ token.rank }}</span> · AC {{ token.ac }}
          </div>
        </div>
        <q-btn v-if="isGm" flat round dense :icon="token.hidden ? 'visibility_off' : 'visibility'" @click="patch({ hidden: !token.hidden })">
          <q-tooltip>{{ token.hidden ? 'แสดงให้ผู้เล่นเห็น' : 'ซ่อนจากผู้เล่น' }}</q-tooltip>
        </q-btn>
        <q-btn v-if="canControl" flat round dense icon="delete" color="negative" @click="$emit('act', 'token:remove', { id: token.id })" />
      </div>

      <div class="q-mt-sm">
        <div class="row items-center text-caption">
          <span>HP {{ token.hp }} / {{ token.maxHp }}</span>
          <q-space />
          <span v-if="character">EP {{ character.ep }} / {{ derived.maxEp }}</span>
        </div>
        <q-linear-progress :value="token.hp / token.maxHp" :color="token.hp / token.maxHp > 0.5 ? 'positive' : token.hp / token.maxHp > 0.25 ? 'warning' : 'negative'" rounded size="10px" />
        <q-linear-progress v-if="character" :value="character.ep / derived.maxEp" color="info" rounded size="6px" class="q-mt-xs" />
      </div>

      <div v-if="canControl" class="row q-gutter-xs q-mt-sm items-center">
        <q-input v-model.number="hpDelta" dense outlined dark type="number" style="width: 80px" label="HP" />
        <q-btn dense unelevated color="negative" icon="remove" @click="adjust(-1)"><q-tooltip>ลด HP</q-tooltip></q-btn>
        <q-btn dense unelevated color="positive" icon="add" @click="adjust(1)"><q-tooltip>เพิ่ม HP</q-tooltip></q-btn>
        <q-space />
        <q-select
          v-model="conditions" dense outlined dark multiple use-chips use-input new-value-mode="add-unique" hide-dropdown-icon
          :options="CONDITIONS" label="สถานะ" style="min-width: 120px; max-width: 200px" @update:model-value="patch({ conditions: $event })"
        />
      </div>
    </q-card-section>

    <template v-if="canControl && !token.down">
      <div class="dawn-divider" />
      <q-card-section class="q-gutter-y-sm">
        <q-select
          :model-value="targetId" :options="targetOptions" dense outlined dark emit-value map-options clearable
          label="เป้าหมาย (คลิกขวาที่โทเคนก็ได้)" @update:model-value="$emit('target', $event)"
        >
          <template #prepend><q-icon name="gps_fixed" color="negative" /></template>
        </q-select>

        <q-btn
          unelevated color="deep-orange-9" icon="sports_kabaddi" no-caps class="full-width"
          :label="`โจมตี (${character ? fmtMod(derived.weaponAttack) + ' · ' + derived.weaponDamage : fmtMod(token.atk) + ' · ' + token.dmg})`"
          :disable="!targetId" @click="attack()"
        />

        <div v-if="character?.skills?.length" class="q-gutter-y-xs">
          <div class="text-caption text-dim">สกิล</div>
          <q-btn
            v-for="s in character.skills" :key="s.id" outline no-caps align="left" class="full-width" size="sm"
            :color="KIND_COLOR[s.kind]" :disable="!usable(s)" @click="attack(s)"
          >
            <div class="column items-start full-width">
              <div class="row full-width no-wrap">
                <span class="ellipsis">{{ splitName(s.name).th }}</span>
                <q-space />
                <span class="q-ml-sm">{{ s.kind === 'passive' ? 'ติดตัว' : `${TIER_COST[s.tier]} EP` }}</span>
              </div>
              <div class="text-caption text-dim ellipsis full-width text-left">{{ skillHint(s) }}</div>
            </div>
            <q-tooltip max-width="320px">{{ s.effect }}<br><i>ราคา: {{ s.cost }}</i></q-tooltip>
          </q-btn>
        </div>
      </q-card-section>
    </template>
    <q-card-section v-else-if="token.down" class="text-center text-negative">หมดสติ</q-card-section>
  </q-card>
  <div v-else class="text-dim text-center q-pa-md text-caption">
    เลือกโทเคนบนแผนที่เพื่อดูการกระทำ<br>ลากเพื่อเคลื่อนที่ · คลิกขวาเพื่อเลือกเป้าหมาย
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { splitName } from '@/game/sheet.js'
import { deriveCharacter, skillDamageDice, isHealingSkill, fmtMod, initialOf, TIER_COST } from '@/game/rules.js'

const props = defineProps({
  token: { type: Object, default: null },
  character: { type: Object, default: null },
  tokens: { type: Array, required: true },
  targetId: { type: String, default: null },
  canControl: { type: Boolean, default: false },
  isGm: { type: Boolean, default: false }
})
const emit = defineEmits(['act', 'target'])

const KIND_TH = { pc: 'ผู้เล่น', npc: 'NPC', monster: 'มอนสเตอร์' }
const KIND_COLOR = { combat: 'deep-orange-4', support: 'teal-4', passive: 'blue-grey-4', ultimate: 'purple-4' }
const CONDITIONS = ['ติดพิษ', 'ติดไฟ', 'มึนงง', 'ติดตรึง', 'ตาบอด', 'หวาดกลัว', 'ล่องหน', 'เสริมพลัง', 'โล่ป้องกัน']

const hpDelta = ref(5)
const conditions = ref([])
watch(() => props.token?.conditions, v => { conditions.value = [...(v ?? [])] }, { immediate: true })

const derived = computed(() => (props.character ? deriveCharacter(props.character) : null))
const targetOptions = computed(() => props.tokens
  .filter(t => t.id !== props.token?.id)
  .map(t => ({ label: `${t.name} (HP ${t.hp}/${t.maxHp})${t.down ? ' 💀' : ''}`, value: t.id })))

function usable (s) {
  if (s.kind === 'passive') return false
  if (s.kind === 'ultimate' && props.character.ultimateUsed) return false
  if (props.character.ep < TIER_COST[s.tier]) return false
  if (s.kind === 'combat' || s.kind === 'ultimate') return Boolean(props.targetId)
  return true
}

function skillHint (s) {
  if (s.kind === 'passive') return s.effect
  if (s.kind === 'support') return isHealingSkill(s) ? `รักษา ${skillDamageDice(s, derived.value.primaryMod)}` : 'ผลตาม GM ตัดสิน'
  return `${fmtMod(derived.value.skillAttack)} · ${skillDamageDice(s, derived.value.primaryMod)}${s.kind === 'ultimate' ? ' · 1 ครั้ง/พักยาว' : ''}`
}

function attack (skill) {
  emit('act', 'attack', { attackerId: props.token.id, targetId: props.targetId, skillId: skill?.id })
}

function adjust (sign) {
  emit('act', 'hp:adjust', { id: props.token.id, delta: sign * Math.abs(Number(hpDelta.value) || 0) })
}

function patch (p) {
  emit('act', 'token:update', { id: props.token.id, patch: p })
}
</script>

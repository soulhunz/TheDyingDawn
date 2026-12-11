<template>
  <q-card v-if="token" flat class="dawn-panel">
    <q-card-section class="q-pb-sm">
      <div class="row items-center no-wrap">
        <q-avatar size="34px" :square="Boolean(portrait)" :style="{ background: token.color }" text-color="white" class="q-mr-sm">
          <img v-if="portrait" :src="portrait" alt="">
          <span v-else>{{ initialOf(token.name) }}</span>
        </q-avatar>
        <div class="col ellipsis">
          <div class="text-subtitle1 text-weight-bold ellipsis">{{ token.name }}</div>
          <div class="text-caption text-dim">
            {{ KIND_TH[token.kind] }}<span v-if="token.rank"> · Rank {{ token.rank }}</span> · AC {{ token.ac }}
          </div>
        </div>
        <q-btn v-if="isGm" flat round dense :icon="token.hidden ? 'visibility_off' : 'visibility'" @click="patch({ hidden: !token.hidden })">
          <q-tooltip>{{ token.hidden ? 'แสดงให้ผู้เล่นเห็น' : 'ซ่อนจากผู้เล่น' }}</q-tooltip>
        </q-btn>
        <q-btn v-if="isGm" flat round dense :icon="token.locked ? 'lock' : 'lock_open'" :color="token.locked ? 'primary' : undefined" @click="patch({ locked: !token.locked })">
          <q-tooltip>{{ token.locked ? 'ปลดล็อก (ผู้เล่นขยับได้)' : 'ล็อกตำแหน่ง (ผู้เล่นขยับไม่ได้)' }}</q-tooltip>
        </q-btn>
        <q-btn v-if="isGm && token.kind !== 'pc'" flat round dense icon="content_copy" @click="$emit('act', 'token:duplicate', { id: token.id })">
          <q-tooltip>คัดลอกโทเคน</q-tooltip>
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

      <div v-if="canControl && (isGm || canAct)" class="row q-gutter-xs q-mt-sm items-center">
        <q-input v-model.number="hpDelta" dense outlined dark type="number" style="width: 80px" label="HP" />
        <q-btn dense unelevated color="negative" icon="remove" @click="adjust(-1)"><q-tooltip>ลด HP</q-tooltip></q-btn>
        <q-btn dense unelevated color="positive" icon="add" @click="adjust(1)"><q-tooltip>เพิ่ม HP</q-tooltip></q-btn>
        <q-space />
        <q-select
          v-model="conditions" dense outlined dark multiple use-chips use-input new-value-mode="add-unique" hide-dropdown-icon
          :options="CONDITIONS" label="สถานะ" style="min-width: 120px; max-width: 200px" @update:model-value="patch({ conditions: $event })"
        />
      </div>
      <div v-if="derived" class="text-caption text-dim q-mt-xs">ความเร็ว {{ derived.speed }} ช่อง/เทิร์น</div>

      <q-expansion-item v-if="isGm" dense dense-toggle icon="tune" label="ตั้งค่าโทเคน (GM)" class="q-mt-sm rounded-borders" header-class="text-primary">
        <div class="q-pa-xs q-gutter-y-sm">
          <q-select
            :model-value="token.size ?? 1" :options="SIZE_OPTIONS" dense outlined dark emit-value map-options label="ขนาดบนแผนที่"
            @update:model-value="patch({ size: $event })"
          />
          <div class="row q-col-gutter-xs">
            <q-input
              v-for="f in VISION_FIELDS" :key="f.key" :model-value="token[f.key] ?? 0" class="col-4" dense outlined dark type="number"
              min="0" max="60" :label="f.label" @change="v => patch({ [f.key]: Number(v) || 0 })"
            >
              <q-tooltip>{{ f.tip }}</q-tooltip>
            </q-input>
          </div>
          <q-input
            v-model="gmNotes" type="textarea" autogrow dense outlined dark maxlength="1000" label="บันทึกลับของ GM (ผู้เล่นไม่เห็น)"
            @blur="gmNotes !== (token.gmNotes ?? '') && patch({ gmNotes })"
          />
        </div>
      </q-expansion-item>
    </q-card-section>

    <template v-if="canControl && !token.down">
      <div class="dawn-divider" />
      <q-card-section class="q-gutter-y-sm">
        <q-btn v-if="moveRemaining > 0 || walkUsed" :outline="!planningWalk" :unelevated="planningWalk" :aria-pressed="planningWalk" :disable="walkUsed"
          color="primary" icon="directions_walk" no-caps class="full-width"
          :label="walkUsed ? 'เดินแล้วในเทิร์นนี้' : planningWalk ? 'ยกเลิกการเลือกทางเดิน' : `เลือกเดิน · เหลือ ${moveRemaining} ช่อง`" @click="$emit('plan-walk')" />
        <q-btn
          :outline="!weaponSelected" :unelevated="weaponSelected" :aria-pressed="weaponSelected"
          color="primary" icon="sports_kabaddi" no-caps class="full-width"
          :label="`โจมตีปกติ · ${attackRange()} ช่อง`"
          :disable="!canAct" @click="attack()"
        >
          <q-tooltip>{{ character ? `${fmtMod(derived.weaponAttack)} · ${derived.weaponDamage}` : `${fmtMod(token.atk)} · ${token.dmg}` }}</q-tooltip>
        </q-btn>
      </q-card-section>

      <div class="dawn-divider" />
      <q-card-section class="q-gutter-y-sm">
        <q-btn :outline="!skillsOpen && !aiming?.skillId" :unelevated="skillsOpen || Boolean(aiming?.skillId)"
          color="primary" icon="auto_fix_high" no-caps class="full-width" label="เลือกสกิล"
          :icon-right="skillsOpen ? 'expand_less' : 'expand_more'" :aria-expanded="skillsOpen" @click="toggleSkills" />
        <div v-if="skillsOpen">
          <div v-if="!skills.length" class="text-caption text-dim q-pa-sm">ไม่มีสกิลที่กดใช้ได้</div>
          <div v-else class="q-gutter-y-xs q-pt-xs">
            <q-btn
              v-for="s in skills" :key="s.id" :outline="aiming?.skillId !== s.id" :unelevated="aiming?.skillId === s.id"
              :aria-pressed="aiming?.skillId === s.id" no-caps align="left" class="full-width" size="sm"
              :color="KIND_COLOR[s.kind]" :disable="!usable(s)" @click="attack(s)"
            >
              <div class="column items-start full-width">
                <div class="row full-width no-wrap">
                  <span class="ellipsis">{{ splitName(s.name).th }}</span>
                  <q-space />
                  <span class="q-ml-sm">{{ TIER_COST[s.tier] }} EP · {{ attackRange(s) }} ช่อง</span>
                </div>
                <div class="text-caption text-dim ellipsis full-width text-left">{{ skillHint(s) }}</div>
              </div>
              <q-tooltip max-width="320px">{{ s.effect }}<br><i>ราคา: {{ s.cost }}</i></q-tooltip>
            </q-btn>
          </div>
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
import { characterPortrait, combatSkills } from '@/game/characterForms.js'
import { attackRange } from '@/game/tactics.js'

const props = defineProps({
  token: { type: Object, default: null },
  character: { type: Object, default: null },
  aiming: { type: Object, default: null },
  canControl: { type: Boolean, default: false },
  canAct: { type: Boolean, default: true },
  moveRemaining: { type: Number, default: 0 },
  planningWalk: Boolean,
  walkUsed: Boolean,
  isGm: { type: Boolean, default: false }
})
const emit = defineEmits(['act', 'aim', 'cancel-aim', 'plan-walk', 'cancel-walk'])
const weaponSelected = computed(() => Boolean(props.aiming && !props.aiming.skillId))
const portrait = computed(() => characterPortrait(props.character))
const skills = computed(() => combatSkills(props.character).filter(skill => skill.kind !== 'passive'))

const KIND_TH = { pc: 'ผู้เล่น', npc: 'NPC', monster: 'มอนสเตอร์' }
const KIND_COLOR = { combat: 'deep-orange-4', support: 'teal-4', ultimate: 'purple-4' }
const CONDITIONS = ['ติดพิษ', 'ติดไฟ', 'มึนงง', 'ติดตรึง', 'ตาบอด', 'หวาดกลัว', 'ล่องหน', 'เสริมพลัง', 'โล่ป้องกัน']

const SIZE_OPTIONS = [
  { label: '1×1 (ปกติ)', value: 1 }, { label: '2×2 (ใหญ่)', value: 2 },
  { label: '3×3 (ใหญ่มาก)', value: 3 }, { label: '4×4 (มหึมา)', value: 4 }
]
const VISION_FIELDS = [
  { key: 'sight', label: 'ระยะมอง', tip: 'มองเห็นได้ไกลกี่ช่อง (0 = ไม่จำกัด)' },
  { key: 'darkvision', label: 'มองในมืด', tip: 'มองเห็นในความมืดได้กี่ช่อง (0 = ไม่มี)' },
  { key: 'light', label: 'แสง', tip: 'ส่องแสงรัศมีกี่ช่อง เช่น ถือคบเพลิง = 4 (0 = ไม่มี)' }
]

const hpDelta = ref(5)
const skillsOpen = ref(false)
const conditions = ref([])
const gmNotes = ref('')
watch(() => props.token?.conditions, v => { conditions.value = [...(v ?? [])] }, { immediate: true })
watch(() => props.token?.id, () => { skillsOpen.value = false })
watch(weaponSelected, selected => { if (selected) skillsOpen.value = false })
watch(() => props.planningWalk, planning => { if (planning) skillsOpen.value = false })
watch(() => [props.token?.id, props.token?.gmNotes], () => { gmNotes.value = props.token?.gmNotes ?? '' }, { immediate: true })

const derived = computed(() => (props.character ? deriveCharacter(props.character) : null))

function usable (s) {
  if (!props.canAct || props.token.down) return false
  if (s.kind === 'ultimate' && props.character.ultimateUsed) return false
  if (props.character.ep < TIER_COST[s.tier]) return false
  return true
}

function skillHint (s) {
  if (s.kind === 'support') return isHealingSkill(s) ? `รักษา ${skillDamageDice(s, derived.value.primaryMod)}` : 'ผลตาม GM ตัดสิน'
  return `${fmtMod(derived.value.skillAttack)} · ${skillDamageDice(s, derived.value.primaryMod)}${s.kind === 'ultimate' ? ' · 1 ครั้ง/พักยาว' : ''}`
}

function toggleSkills () {
  skillsOpen.value = !skillsOpen.value
  if (skillsOpen.value) emit('cancel-walk')
  if ((skillsOpen.value && weaponSelected.value) || (!skillsOpen.value && props.aiming?.skillId)) emit('cancel-aim')
}

function attack (skill) {
  emit('aim', { attackerId: props.token.id, skillId: skill?.id })
}

function adjust (sign) {
  emit('act', 'hp:adjust', { id: props.token.id, delta: sign * Math.abs(Number(hpDelta.value) || 0) })
}

function patch (p) {
  emit('act', 'token:update', { id: props.token.id, patch: p })
}
</script>

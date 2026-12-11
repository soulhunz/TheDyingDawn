<template>
  <q-dialog ref="dialogRef" persistent maximized-on-mobile @hide="onDialogHide">
    <q-card class="dawn-panel column no-wrap" style="width: 1000px; max-width: 96vw; max-height: 94vh">
      <q-card-section class="row items-center q-pb-sm">
        <q-icon name="badge" size="28px" color="primary" class="q-mr-sm" />
        <div class="text-h6">{{ c.id ? 'แก้ไขตัวละคร' : 'สร้างตัวละครใหม่' }}</div>
        <q-space />
        <q-btn flat round dense icon="close" @click="onDialogCancel" />
      </q-card-section>
      <div class="dawn-divider" />

      <q-card-section class="col scroll">
        <div class="row q-col-gutter-lg">
          <!-- left: identity -->
          <div class="col-12 col-md-6 q-gutter-y-md">
            <q-select v-if="!c.id" v-model="libraryPick" :options="libraryOptions" outlined dense dark
              emit-value map-options clearable label="เลือกจากตัวละครของฉัน" @update:model-value="applyLibraryCard">
              <template #prepend><q-icon name="person_search" /></template>
              <template #no-option><q-item><q-item-section>{{ libraryEmptyText }}</q-item-section></q-item></template>
            </q-select>
            <q-select
              v-if="!c.id" v-model="novelPick" :options="novelOptions" outlined dense dark emit-value map-options clearable
              label="เริ่มจากตัวละครในนิยาย (ไม่บังคับ)" @update:model-value="applyNovel"
            >
              <template #prepend><q-icon name="auto_stories" /></template>
            </q-select>

            <div class="row q-col-gutter-sm">
              <q-input v-model="c.name" class="col" outlined dense dark label="ชื่อตัวละคร" maxlength="40" />
              <div class="col-auto">
                <q-btn round unelevated :style="{ background: c.color }" icon="palette">
                  <q-popup-proxy><q-color v-model="c.color" no-header default-view="palette" format-model="hex" /></q-popup-proxy>
                  <q-tooltip>สีโทเคน</q-tooltip>
                </q-btn>
              </div>
            </div>

            <q-banner v-if="locked" dense rounded class="bg-dark text-caption">
              <template #avatar><q-icon name="lock" color="primary" /></template>
              เผ่า สายพลัง ค่าสถานะ และเกราะ ล็อกหลังสร้างตัวละคร — ขอให้ GM ปรับให้ได้
            </q-banner>
            <q-select
              v-model="c.raceId" :options="raceOptions" outlined dense dark emit-value map-options label="เผ่าพันธุ์" :disable="locked"
            >
              <template #prepend><q-icon name="groups" /></template>
            </q-select>
            <div v-if="derived.raceNote" class="text-caption text-primary"><q-icon name="auto_awesome" /> โบนัสเผ่า: {{ derived.raceNote }}</div>
            <q-input v-model="c.subrace" outlined dense dark label="เผ่าย่อย / รายละเอียด" maxlength="60" />
            <q-expansion-item v-if="race" dense dense-toggle icon="info" label="ข้อมูลเผ่า" class="rounded-borders" header-class="text-primary">
              <div class="q-pa-sm text-body2">
                <div><b>จุดเด่น:</b> {{ race.traits }}</div>
                <div class="q-mt-xs prewrap"><b>เผ่าย่อย:</b> {{ race.subraces }}</div>
                <div class="q-mt-xs"><b>จุดอ่อน:</b> {{ race.weaknesses }}</div>
              </div>
            </q-expansion-item>

            <div>
              <div class="text-subtitle2 q-mb-xs">สายพลัง (เปรียบเหมือนอาชีพ)</div>
              <div class="row q-col-gutter-xs">
                <div v-for="(meta, id) in SOURCES" :key="id" class="col-6 col-sm-4">
                  <q-card
                    flat bordered class="q-pa-sm full-height" :class="locked ? 'source-locked' : 'cursor-pointer'"
                    :style="c.source === id ? `border-color:${meta.color}; background: ${meta.color}22` : ''"
                    @click="!locked && setSource(id)"
                  >
                    <div class="row items-center no-wrap">
                      <q-icon :name="meta.icon" :style="{ color: meta.color }" size="22px" class="q-mr-xs" />
                      <div class="text-weight-bold ellipsis">{{ splitName(data.sourceById[id]?.name ?? id).th }}</div>
                    </div>
                    <div class="text-caption text-dim">{{ meta.role }} · d{{ meta.hitDie }} · {{ abilityShort(meta.primary) }}</div>
                  </q-card>
                </div>
              </div>
              <div v-if="data.sourceById[c.source]" class="text-caption text-dim q-mt-xs">{{ data.sourceById[c.source].strengths }}</div>
            </div>

            <div class="row q-col-gutter-sm">
              <q-input v-model.number="c.level" :disable="!canEditProgress" class="col-4" type="number" outlined dense dark label="เลเวล" min="1" max="20" />
              <q-input v-model.number="c.xp" :disable="!canEditProgress" class="col-4" type="number" outlined dense dark label="XP" min="0" />
              <q-input
                v-model.number="c.armor" :disable="locked" class="col-4" type="number" outlined dense dark label="เกราะ (+AC)" min="0"
                :max="isGm ? 10 : PLAYER_START_ARMOR_MAX" :hint="!isGm && !c.id ? `เริ่มได้ไม่เกิน +${PLAYER_START_ARMOR_MAX}` : undefined"
              />
            </div>
            <q-input v-model="c.notes" type="textarea" autogrow outlined dense dark label="ประวัติ / บันทึก" maxlength="2000" />

            <div>
              <div class="row items-center q-mb-xs">
                <div class="text-subtitle2">สัมภาระ ({{ c.inventory.length }}/{{ MAX_INVENTORY }})</div>
                <q-space />
                <q-btn flat dense no-caps icon="add" label="เพิ่ม" :disable="c.inventory.length >= MAX_INVENTORY" @click="addItem" />
              </div>
              <div v-for="(it, i) in c.inventory" :key="it.id" class="row q-col-gutter-xs items-center q-mb-xs">
                <q-input v-model="it.name" class="col-5" dense outlined dark maxlength="60" placeholder="ชื่อของ" />
                <q-input v-model.number="it.qty" class="col-2" dense outlined dark type="number" min="0" />
                <q-input v-model="it.note" class="col" dense outlined dark maxlength="200" placeholder="หมายเหตุ" />
                <div class="col-auto"><q-btn flat dense round size="sm" icon="close" @click="c.inventory.splice(i, 1)" /></div>
              </div>
            </div>
          </div>

          <!-- right: stats and skills -->
          <div class="col-12 col-md-6 q-gutter-y-md">
            <div>
              <div class="row items-center q-mb-xs">
                <div class="text-subtitle2">ค่าสถานะ</div>
                <q-space />
                <q-btn flat dense no-caps icon="casino" label="ทอย 4d6" :disable="locked" @click="rollStats" />
                <q-btn flat dense no-caps icon="format_list_numbered" label="ชุดมาตรฐาน" :disable="locked" @click="standardArray" />
              </div>
              <div class="row q-col-gutter-sm">
                <div v-for="a in ABILITIES" :key="a.key" class="col-4">
                  <q-input
                    v-model.number="c.abilities[a.key]" :disable="locked" type="number" outlined dense dark
                    :min="isGm ? 1 : PLAYER_ABILITY_RANGE[0]" :max="isGm ? 30 : PLAYER_ABILITY_RANGE[1]"
                    :label="`${a.short} ${a.th}`" :bg-color="a.key === SOURCES[c.source].primary ? 'brown-10' : undefined"
                  >
                    <template #append><span class="text-caption text-primary">{{ fmtMod(mod(c.abilities[a.key])) }}</span></template>
                  </q-input>
                </div>
              </div>
            </div>

            <div class="row q-col-gutter-sm text-center">
              <div v-for="s in derivedStats" :key="s.label" class="col-4 col-sm-2">
                <div class="dawn-panel q-pa-xs">
                  <div class="text-caption text-dim">{{ s.label }}</div>
                  <div class="text-subtitle1 text-weight-bold">{{ s.value }}</div>
                </div>
              </div>
            </div>

            <div>
              <div class="row items-center">
                <div class="text-subtitle2">สกิล ({{ c.skills.length }}/{{ maxSkills }})</div>
                <q-space />
                <q-toggle v-model="showAllSources" dense checked-icon="check" unchecked-icon="remove" label="สกิลข้ามสาย" class="text-caption" />
              </div>
              <div class="text-caption text-dim q-mb-xs">ปลดล็อกถึง Tier {{ derived.maxTier }} ที่เลเวล {{ derived.level }}</div>
              <q-list dense bordered separator class="rounded-borders" style="max-height: 320px; overflow: auto">
                <q-item v-for="s in skillChoices" :key="s.id" tag="label" :disable="!isPicked(s.id) && c.skills.length >= maxSkills">
                  <q-item-section side top>
                    <q-checkbox :model-value="isPicked(s.id)" checked-icon="check_token" unchecked-icon="empty_token" dense @update:model-value="toggleSkill(s)" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>
                      {{ splitName(s.name).th }}
                      <q-badge :color="KIND_COLOR[skillKind(s.category)]" class="q-ml-xs">{{ KIND_TH[skillKind(s.category)] }}</q-badge>
                      <q-badge outline color="primary" class="q-ml-xs">T{{ tierNumber(s.tier) }} · {{ TIER_COST[tierNumber(s.tier)] }} EP</q-badge>
                    </q-item-label>
                    <q-item-label caption>{{ s.effect }}</q-item-label>
                    <q-item-label caption class="text-warning">เงื่อนไข: {{ s.requirement }} · ราคา: {{ s.cost }}</q-item-label>
                  </q-item-section>
                </q-item>
              </q-list>
              <q-expansion-item v-if="c.skills.some(skill => skill.kind !== 'passive')" dense label="ระยะและพื้นที่สกิล" icon="tune">
                <div v-for="skill in c.skills.filter(item => item.kind !== 'passive')" :key="skill.id" class="q-pa-xs">
                  <div class="text-caption">{{ skill.name }}</div>
                  <div class="row q-col-gutter-xs">
                    <q-input :model-value="skill.range ?? 6" class="col" dense outlined type="number" min="1" :max="MAX_SKILL_RANGE"
                      label="ระยะ (ช่อง)" @update:model-value="skill.range = Number($event)" />
                    <q-input :model-value="skill.radius ?? 0" class="col" dense outlined type="number" min="0" :max="MAX_SKILL_RADIUS"
                      label="รัศมี (0 = เป้าหมายเดียว)" @update:model-value="skill.radius = Number($event)" />
                  </div>
                </div>
              </q-expansion-item>
            </div>
          </div>
        </div>
      </q-card-section>

      <div class="dawn-divider" />
      <q-card-actions align="right" class="q-pa-md">
        <q-btn flat label="ยกเลิก" @click="onDialogCancel" />
        <q-btn unelevated color="primary" icon="save" label="บันทึกตัวละคร" :disable="!c.name.trim()" @click="save" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { reactive, ref, computed } from 'vue'
import { useDialogPluginComponent } from 'quasar'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import { roll } from '@/game/dice.js'
import { MAX_SKILL_RANGE, MAX_SKILL_RADIUS } from '@/game/characterForms.js'
import {
  ABILITIES, SOURCES, STANDARD_ARRAY, TIER_COST, MAX_INVENTORY, PLAYER_ABILITY_RANGE, PLAYER_START_ARMOR_MAX,
  newCharacter, deriveCharacter, characterFromNovel, skillSnapshot, skillKind, tierNumber, mod, fmtMod, SKILL_PREFIX_TO_SOURCE
} from '@/game/rules.js'

const props = defineProps({
  character: { type: Object, default: null },
  isGm: { type: Boolean, default: false },
  libraryCards: { type: Array, default: () => [] },
  libraryEmptyText: { type: String, default: 'ยังไม่มีตัวละครในคลัง' }
})
defineEmits([...useDialogPluginComponent.emits])
const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()

const data = useDataStore()
const clone = v => JSON.parse(JSON.stringify(v))
const c = reactive(clone(props.character ? { ...newCharacter(), ...props.character } : newCharacter()))
c.inventory ??= []
const novelPick = ref(null)
const libraryPick = ref(null)
const libraryOptions = computed(() => props.libraryCards.map(card => ({ label: card.name, value: card.id })))
const showAllSources = ref(false)

const KIND_COLOR = { combat: 'deep-orange-8', support: 'teal-8', passive: 'blue-grey-7', ultimate: 'purple-8' }
const KIND_TH = { combat: 'ต่อสู้', support: 'สนับสนุน', passive: 'ติดตัว', ultimate: 'ท่าไม้ตาย' }

const canEditProgress = computed(() => props.isGm)
// players can't change race/source/stats/armor after creation (the server enforces this too)
const locked = computed(() => Boolean(c.id) && !props.isGm)
const derived = computed(() => deriveCharacter(c, { base: true }))
const maxSkills = computed(() => derived.value.maxSkills)
const race = computed(() => data.raceById[c.raceId])

const derivedStats = computed(() => [
  { label: 'HP', value: derived.value.maxHp },
  { label: 'EP', value: derived.value.maxEp },
  { label: 'AC', value: derived.value.ac },
  { label: 'ชำนาญ', value: fmtMod(derived.value.prof) },
  { label: 'อาวุธ', value: fmtMod(derived.value.weaponAttack) },
  { label: 'สกิล', value: fmtMod(derived.value.skillAttack) }
])

const raceOptions = computed(() => data.races.map(r => ({ label: `${splitName(r.name).th} — ${splitName(r.name).en}`, value: r.id })))
const novelOptions = computed(() => data.characters
  .filter(ch => /\(RAC\d{2}\)/.test(ch.raceInfo))
  .map(ch => ({ label: `${splitName(ch.name).th} · ${ch.role}`, value: ch.id })))

const skillChoices = computed(() => {
  const list = showAllSources.value ? data.skills : (data.skillsBySource[c.source] ?? [])
  return list.filter(s => tierNumber(s.tier) <= derived.value.maxTier || c.skills.some(p => p.id === s.id))
})

const abilityShort = key => ABILITIES.find(a => a.key === key)?.short
const isPicked = id => c.skills.some(s => s.id === id)

function toggleSkill (s) {
  const i = c.skills.findIndex(p => p.id === s.id)
  if (i >= 0) c.skills.splice(i, 1)
  else if (c.skills.length < maxSkills.value) c.skills.push(skillSnapshot(s))
}

function setSource (id) {
  if (c.source === id) return
  c.source = id
  // drop skills of other sources unless cross-source is enabled
  if (!showAllSources.value) c.skills = c.skills.filter(s => SKILL_PREFIX_TO_SOURCE[s.id.slice(0, 3)] === id)
  // new characters: re-arrange stats so the source's main ability is highest
  if (!c.id) standardArray()
}

function rollStats () {
  for (const a of ABILITIES) c.abilities[a.key] = roll('4d6kh3').total
}

function standardArray () {
  const primary = SOURCES[c.source].primary
  const order = [primary, 'con', 'dex', 'str', 'wis', 'int', 'cha'].filter((k, i, a) => a.indexOf(k) === i).slice(0, 6)
  order.forEach((k, i) => { c.abilities[k] = STANDARD_ARRAY[i] })
}

function applyNovel (id) {
  const row = data.characterById[id]
  if (!row) return
  libraryPick.value = null
  const pre = characterFromNovel(row, data.skills)
  Object.assign(c, { ...pre, id: c.id, ownerId: c.ownerId, color: c.color, notes: `${row.trait}\n${row.backstory}`.trim() })
}

function applyLibraryCard (id) {
  const card = props.libraryCards.find(item => item.id === id)
  if (!card) return
  novelPick.value = null
  const pre = newCharacter()
  const raceName = card.race?.trim().toLowerCase()
  const raceAlias = raceName === 'ปีศาจ' ? 'rac13' : raceName
  const race = raceName && data.races.find(row => {
    const { th, en } = splitName(row.name)
    const names = [row.id, th, en, ...th.split('/'), ...en.split('/')]
    return names.some(value => value.trim().toLowerCase() === raceAlias)
  })
  pre.name = card.name.slice(0, 40)
  if (race) pre.raceId = race.id
  else if (card.race) pre.subrace = card.race.slice(0, 60)
  const [min, max] = props.isGm ? [1, 30] : PLAYER_ABILITY_RANGE
  for (const { key } of ABILITIES) {
    const value = card.abilities?.[key]
    if (Number.isInteger(value) && value >= min && value <= max) pre.abilities[key] = value
  }
  if (props.isGm && Number.isInteger(card.level) && card.level >= 1 && card.level <= 20) pre.level = card.level
  pre.notes = [
    card.characterClass && `คลาส ${card.characterClass}`,
    card.role && `บทบาท ${card.role}`,
    card.background,
    card.proficiencies && `ความชำนาญและภาษา\n${card.proficiencies}`,
    card.equipment && `สัมภาระ\n${card.equipment}`,
    ...(card.skills ?? []).map(skill => [skill.name, skill.effect].filter(Boolean).join(' — '))
  ].filter(Boolean).join('\n\n').slice(0, 2000)
  Object.assign(c, { ...pre, color: c.color })
}

let itemSeq = 0
function addItem () {
  c.inventory.push({ id: `i${Date.now().toString(36)}${itemSeq++}`, name: '', qty: 1, note: '' })
}

function save () {
  const out = clone(c)
  out.inventory = out.inventory.filter(it => it.name.trim())
  out.hp = props.character?.hp ?? null
  out.ep = props.character?.ep ?? null
  onDialogOK({ character: out, libraryId: libraryPick.value })
}
</script>

<style scoped>
.source-locked { opacity: 0.6; cursor: not-allowed; }
</style>

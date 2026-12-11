<template>
  <q-dialog ref="dialogRef" position="left" @hide="onDialogHide">
    <q-card v-if="character" class="dawn-panel column no-wrap sheet-panel">
      <div v-if="sheetBackground" class="sheet-background" aria-hidden="true">
        <img :src="sheetBackground" alt="" draggable="false">
      </div>
      <q-card-section class="row items-center no-wrap q-pb-sm">
        <q-avatar square size="48px" :style="{ background: character.color }" text-color="white" class="q-mr-md sheet-avatar">
          <img v-if="portrait" :src="portrait" alt="">
          <span v-else>{{ initialOf(character.name) }}</span>
        </q-avatar>
        <div class="col ellipsis">
          <div class="text-h6 ellipsis">{{ character.name }}</div>
          <div v-if="activeForm" class="text-primary ellipsis">{{ activeForm.name }}</div>
          <div class="text-caption text-dim ellipsis">
            Lv{{ activeForm?.level ?? d.level }} · {{ activeForm?.race || raceName }}<span v-if="character.subrace && !activeForm?.race"> ({{ character.subrace }})</span> · {{ activeForm?.characterClass || sourceName }} · {{ ownerName }}
          </div>
        </div>
        <q-btn
          v-if="canEdit" flat round dense :icon="secret ? 'visibility_off' : 'visibility'" :color="secret ? 'purple-4' : 'grey'"
          @click="secret = !secret"
        >
          <q-tooltip>{{ secret ? 'ทอยลับ (เห็นเฉพาะคุณกับ GM)' : 'ทอยเปิดเผย' }}</q-tooltip>
        </q-btn>
        <q-btn v-if="canEdit" flat round dense icon="edit" @click="onDialogOK('edit')"><q-tooltip>แก้ไข</q-tooltip></q-btn>
        <q-btn flat round dense icon="close" @click="onDialogCancel" />
      </q-card-section>

      <q-card-section v-if="character.forms?.length && mayTransform" class="q-pt-none">
        <q-select :model-value="activeForm?.id ?? null" :options="formOptions" dense outlined emit-value map-options
          :display-value="activeForm?.name ?? 'ร่างปกติ'"
          label="ร่างปัจจุบัน" :disable="transforming" :loading="transforming" @update:model-value="transform" />
        <div v-if="!character.formsApproved" class="row items-center q-gutter-sm q-mt-xs">
          <span class="text-caption text-dim">ค่าสถานะและสกิลร่างแปลงรอ GM อนุมัติ</span>
          <q-btn v-if="session.room?.isGm" dense outline color="primary" label="อนุมัติร่างแปลง"
            @click="run('character:approve-forms', { id: character.id })" />
        </div>
      </q-card-section>

      <q-tabs v-model="tab" dense no-caps align="left" active-color="primary" indicator-color="primary" class="text-dim">
        <q-tab name="main" icon="shield" label="ภาพรวม" />
        <q-tab name="skills" icon="auto_fix_high" :label="`สกิล (${activeForm?.skills.length ?? skills.length})`" />
        <q-tab name="items" icon="backpack" :label="`สัมภาระ (${character.inventory?.length ?? 0})`" />
        <q-tab name="notes" icon="history_edu" label="บันทึก" />
      </q-tabs>
      <div class="dawn-divider" />

      <q-tab-panels v-model="tab" animated class="col bg-transparent sheet-details">
        <q-tab-panel name="main" class="q-gutter-y-md">
          <section v-if="activeForm && (activeForm.role || formStats.length || formNotes.length)" class="dawn-panel q-pa-sm">
            <h2 class="text-subtitle1 q-ma-none">ข้อมูลประจำร่าง</h2>
            <p v-if="activeForm.role" class="q-mb-sm">{{ activeForm.role }}</p>
            <dl v-if="formStats.length" class="row q-gutter-sm q-ma-none">
              <div v-for="stat in formStats" :key="stat.label">
                <dt class="text-caption text-dim">{{ stat.label }}</dt>
                <dd class="q-ma-none text-weight-bold">{{ stat.value }}</dd>
              </div>
            </dl>
            <div v-for="note in formNotes" :key="note.key" class="q-mt-sm">
              <div class="text-caption text-dim">{{ note.label }}</div>
              <div class="prewrap">{{ note.value }}</div>
            </div>
          </section>
          <div v-if="activeForm" class="text-subtitle2">ค่าสถานะที่ใช้บนโต๊ะ</div>
          <div class="row q-col-gutter-sm text-center">
            <div v-for="s in vitals" :key="s.label" class="col-4 col-sm-2">
              <div
                class="dawn-panel q-pa-xs stat" :class="{ rollable: s.roll && canCheck }"
                @click="s.roll && canCheck && check(s.roll)"
              >
                <div class="text-caption text-dim">{{ s.label }}</div>
                <div class="text-subtitle1 text-weight-bold">{{ s.value }}</div>
              </div>
            </div>
          </div>
          <div>
            <q-linear-progress :value="character.hp / d.maxHp" color="positive" rounded size="10px" />
            <q-linear-progress :value="character.ep / d.maxEp" color="info" rounded size="6px" class="q-mt-xs" />
          </div>

          <div>
            <div class="text-subtitle2 q-mb-xs">
              ค่าความสามารถ <span v-if="canCheck" class="text-caption text-dim">— แตะเพื่อทอย d20</span>
            </div>
            <div class="row q-col-gutter-sm text-center">
              <div v-for="a in ABILITIES" :key="a.key" class="col-4 col-sm-2">
                <div
                  class="dawn-panel q-pa-xs stat" :class="{ primary: a.key === d.primary, rollable: canCheck }"
                  @click="canCheck && check(a.key)"
                >
                  <div class="text-caption text-dim">{{ a.short }}</div>
                  <div class="text-h6 text-weight-bold">{{ fmtMod(mod(abilities[a.key])) }}</div>
                  <div class="text-caption">{{ abilities[a.key] }}</div>
                  <q-tooltip>{{ a.th }}</q-tooltip>
                </div>
              </div>
            </div>
          </div>

          <div class="row q-col-gutter-sm">
            <div class="col-12 col-sm-6">
              <div class="dawn-panel q-pa-sm">
                <div class="row items-center">
                  <div class="col">
                    <div class="text-caption text-dim">อาวุธ</div>
                    <div>โจมตี {{ fmtMod(d.weaponAttack) }} · ดาเมจ {{ d.weaponDamage }}</div>
                  </div>
                  <q-btn
                    v-if="canEdit" dense unelevated color="deep-orange-9" icon="sports_kabaddi" no-caps label="โจมตี"
                    :disable="Boolean(turnBlock)" @click="attack(null)"
                  />
                </div>
              </div>
            </div>
            <div class="col-12 col-sm-6">
              <div class="dawn-panel q-pa-sm text-caption">
                <div>สกิล {{ fmtMod(d.skillAttack) }} · ชำนาญ {{ fmtMod(d.prof) }} · XP {{ character.xp }}</div>
                <div v-if="character.ultimateUsed" class="text-grey"><q-icon name="bolt" /> ใช้ท่าไม้ตายแล้ว (พักยาวเพื่อฟื้นฟู)</div>
                <div v-if="d.raceNote" class="text-primary"><q-icon name="auto_awesome" /> โบนัสเผ่า: {{ d.raceNote }}</div>
              </div>
            </div>
          </div>
          <div v-if="canEdit" class="text-caption text-dim">{{ actionHint }}</div>
        </q-tab-panel>

        <q-tab-panel v-if="activeForm" name="skills">
          <div class="text-subtitle2 q-mb-sm">{{ activeForm.name }}</div>
          <q-list v-if="formSkills.length" bordered separator class="rounded-borders">
            <q-item v-for="(skill, index) in formSkills" :key="skill.id ?? index">
              <q-item-section>
                <q-item-label>{{ skill.name }}</q-item-label>
                <q-item-label caption class="prewrap">{{ skill.effect }}</q-item-label>
              </q-item-section>
              <q-item-section v-if="canEdit && character.formsApproved" side>
                <q-btn dense unelevated no-caps :color="KIND_COLOR[skill.kind]" icon="bolt"
                  :label="`ใช้ · ${TIER_COST[skill.tier]} EP`" :disable="!canUse(skill)" @click="attack(skill.id)">
                  <q-tooltip v-if="!canUse(skill)">{{ blockReason(skill) }}</q-tooltip>
                </q-btn>
              </q-item-section>
            </q-item>
          </q-list>
          <div v-else class="text-caption text-dim">ร่างนี้ยังไม่มีสกิลประจำร่าง</div>
        </q-tab-panel>
        <q-tab-panel v-else name="skills">
          <div class="text-caption text-dim q-mb-sm">ใช้ได้ {{ character.skills.length }}/{{ d.maxSkills }} สกิล · EP {{ character.ep }}/{{ d.maxEp }} · {{ actionHint }}</div>
          <q-list v-if="character.skills.length" bordered separator class="rounded-borders">
            <q-item v-for="s in character.skills" :key="s.id">
              <q-item-section>
                <q-item-label>
                  {{ splitName(s.name).th }}
                  <q-badge :color="KIND_COLOR[s.kind]" class="q-ml-xs">{{ KIND_TH[s.kind] }}</q-badge>
                  <q-badge outline color="primary" class="q-ml-xs">T{{ s.tier }} · {{ TIER_COST[s.tier] }} EP</q-badge>
                </q-item-label>
                <q-item-label caption class="prewrap">{{ s.effect }}</q-item-label>
              </q-item-section>
              <q-item-section v-if="canEdit && s.kind !== 'passive'" side>
                <q-btn
                  dense unelevated no-caps :color="KIND_COLOR[s.kind]" icon="bolt" label="ใช้"
                  :disable="!canUse(s)" @click="attack(s.id)"
                >
                  <q-tooltip v-if="!canUse(s)">{{ blockReason(s) }}</q-tooltip>
                </q-btn>
              </q-item-section>
            </q-item>
          </q-list>
          <div v-else class="text-caption text-dim">ยังไม่มีสกิล</div>
        </q-tab-panel>

        <q-tab-panel name="items">
          <q-list v-if="character.inventory?.length" bordered separator class="rounded-borders">
            <q-item v-for="it in character.inventory" :key="it.id">
              <q-item-section avatar><q-icon name="inventory_2" color="amber-6" /></q-item-section>
              <q-item-section>
                <q-item-label>{{ it.name }}</q-item-label>
                <q-item-label v-if="it.note" caption>{{ it.note }}</q-item-label>
              </q-item-section>
              <q-item-section side>×{{ it.qty }}</q-item-section>
            </q-item>
          </q-list>
          <div v-else class="text-caption text-dim">ไม่มีสัมภาระ<span v-if="canEdit"> — เพิ่มได้จากปุ่มแก้ไข</span></div>
        </q-tab-panel>

        <q-tab-panel name="notes">
          <div v-if="character.notes" class="prewrap text-body2">{{ character.notes }}</div>
          <div v-else class="text-caption text-dim">ยังไม่มีบันทึก</div>
        </q-tab-panel>
      </q-tab-panels>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useDataStore } from '@/stores/data.js'
import { useSessionStore } from '@/stores/session.js'
import { splitName } from '@/game/sheet.js'
import { ABILITIES, TIER_COST, deriveCharacter, initialOf, mod, fmtMod } from '@/game/rules.js'
import { activeCharacterForm, characterFullPortrait, characterPortrait, combatAbilities, combatSkills, CHARACTER_CARD_STATS } from '@/game/characterForms.js'

const props = defineProps({
  characterId: { type: String, required: true },
  canEdit: { type: Boolean, default: false },
  beginAttack: { type: Function, required: true }
})
defineEmits([...useDialogPluginComponent.emits])
const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()

const $q = useQuasar()
const data = useDataStore()
const session = useSessionStore()
const KIND_COLOR = { combat: 'deep-orange-8', support: 'teal-8', passive: 'blue-grey-7', ultimate: 'purple-8' }
const KIND_TH = { combat: 'ต่อสู้', support: 'สนับสนุน', passive: 'ติดตัว', ultimate: 'ท่าไม้ตาย' }

const tab = ref('main')
const secret = ref(false)
const transforming = ref(false)

const character = computed(() => session.room?.characters[props.characterId] ?? null)
const activeForm = computed(() => activeCharacterForm(character.value))
const skills = computed(() => combatSkills(character.value))
const abilities = computed(() => character.value ? combatAbilities(character.value) : {})
const formSkills = computed(() => character.value?.formsApproved ? skills.value : (activeForm.value?.skills ?? []))
const formStats = computed(() => [
  ...CHARACTER_CARD_STATS.map(({ key, label }) => ({ label, value: activeForm.value?.stats?.[key] })),
  ...ABILITIES.map(({ key, short }) => ({ label: short, value: activeForm.value?.abilities?.[key] }))
].filter(stat => stat.value !== undefined))
const formNotes = computed(() => [
  { key: 'proficiencies', label: 'ความชำนาญและภาษา' },
  { key: 'equipment', label: 'สัมภาระ' },
  { key: 'background', label: 'ภูมิหลัง' }
].map(note => ({ ...note, value: activeForm.value?.[note.key] })).filter(note => note.value))
const portrait = computed(() => characterPortrait(character.value))
const sheetBackground = computed(() => characterFullPortrait(character.value) ?? portrait.value)
const mayTransform = computed(() => session.room?.isGm || (session.room?.combat.active && character.value?.ownerId === session.room?.me))
const formOptions = computed(() => [
  { label: 'ร่างปกติ', value: null },
  ...(character.value?.forms ?? []).map(form => ({ label: form.name, value: form.id }))
])
// the character was deleted (or the room closed) while the sheet was open
watch(character, c => { if (!c) onDialogCancel() })

const d = computed(() => deriveCharacter(character.value))
const token = computed(() => session.tokensList.find(t => t.characterId === props.characterId) ?? null)
const canCheck = computed(() => props.canEdit && token.value && !token.value.down &&
  session.room?.combat.active && session.room.combat.currentTokenId === token.value.id)
const raceName = computed(() => splitName(data.raceById[character.value.raceId]?.name ?? character.value.raceId).th)
const sourceName = computed(() => splitName(data.sourceById[character.value.source]?.name ?? character.value.source).th)
const ownerName = computed(() => session.room?.players[character.value.ownerId]?.name ?? '—')
const vitals = computed(() => [
  { label: 'HP', value: `${character.value.hp}/${d.value.maxHp}` },
  { label: 'EP', value: `${character.value.ep}/${d.value.maxEp}` },
  { label: 'AC', value: d.value.ac },
  { label: 'Initiative', value: fmtMod(d.value.initiative), roll: 'init' },
  { label: 'ความเร็ว', value: d.value.speed },
  { label: 'Tier สูงสุด', value: d.value.maxTier }
])
const actionHint = computed(() => (token.value
  ? 'กดโจมตีหรือใช้สกิล แล้วเลือกเป้าหมายบนแผนที่'
  : 'วางตัวละครบนแผนที่ก่อน จึงจะโจมตีหรือใช้สกิลได้'))

const turnBlock = computed(() => {
  if (!token.value) return 'ยังไม่ได้วางตัวละครบนแผนที่'
  if (token.value.down) return 'ตัวละครหมดสติ'
  const combat = session.room?.combat
  if (!combat?.active) return 'รอ GM เริ่มเล่นก่อน'
  if (combat.currentTokenId !== token.value.id) return 'ยังไม่ถึงเทิร์นของตัวเอง'
  return combat.actionUsed ? 'ใช้ Action ของเทิร์นนี้แล้ว' : ''
})

function blockReason (s) {
  if (turnBlock.value) return turnBlock.value
  if (s.kind === 'ultimate' && character.value.ultimateUsed) return 'ใช้ท่าไม้ตายไปแล้ว'
  if (character.value.ep < (TIER_COST[s.tier] ?? 1)) return 'EP ไม่พอ'
  return ''
}
const canUse = s => !blockReason(s)

async function run (type, payload) {
  try {
    await session.act(type, payload)
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message, timeout: 2500 })
  }
}

function check (ability) {
  run('tactics:check', { characterId: props.characterId, ability, secret: secret.value })
}

async function transform (formId) {
  if (transforming.value) return
  transforming.value = true
  try {
    await run('character:transform', { id: props.characterId, formId })
  } finally {
    transforming.value = false
  }
}

function attack (skillId) {
  if (!token.value) return
  if (props.beginAttack({ attackerId: token.value.id, skillId: skillId ?? undefined })) onDialogCancel()
}
</script>

<style scoped>
.sheet-panel {
  width: 760px;
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  position: relative;
  isolation: isolate;
  overflow: hidden;
}
.sheet-background { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
.sheet-background img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: right center; }
.sheet-background::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgb(24 16 11 / 91%), rgb(24 16 11 / 68%) 55%, rgb(24 16 11 / 52%)),
    linear-gradient(180deg, rgb(24 16 11 / 58%), transparent 36%, rgb(24 16 11 / 24%));
}
.sheet-details { min-width: 0; min-height: 0; }
.primary { border-color: var(--dawn-gold); }
.stat { transition: transform 0.1s, border-color 0.1s; }
.rollable { cursor: pointer; }
.rollable:hover { border-color: var(--dawn-gold); transform: translateY(-1px); }
.sheet-avatar { box-shadow: 0 0 0 3px var(--dawn-gold); }
</style>

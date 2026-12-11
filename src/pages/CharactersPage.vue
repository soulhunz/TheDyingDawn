<template>
  <q-page class="dawn-library-page">
    <header class="q-mb-lg">
      <q-btn v-if="draft" flat no-caps icon="arrow_back" label="กลับไปรายการตัวละคร"
        :disable="busy || reading" @click="closeCharacter" />
      <q-btn v-else flat no-caps icon="arrow_back" label="กลับ" to="/" />
      <h1 class="font-title text-h3 q-my-md">{{ heading }}</h1>
    </header>

    <q-banner v-if="error" rounded class="bg-negative text-white q-mb-md" role="alert">{{ error }}</q-banner>
    <div v-if="!draft && busy" class="q-pa-lg text-center" role="status">
      <q-spinner color="primary" size="24px" aria-hidden="true" /> กำลังโหลดตัวละคร
    </div>
    <q-card v-else-if="!draft && !error" class="library-panel" flat bordered>
      <q-list v-if="characters.length" separator>
        <q-item v-for="character in characters" :key="character.id" clickable @click="openCharacter(character)">
          <q-item-section avatar>
            <CharacterPortrait class="library-avatar" :image="character.portrait"
              :mode="character.portraitMode" :crop="character.crop" />
          </q-item-section>
          <q-item-section>
            <q-item-label>{{ character.name }}</q-item-label>
            <q-item-label v-if="character.race || character.characterClass" caption>{{ characterSummary(character) }}</q-item-label>
          </q-item-section>
          <q-item-section side><q-icon name="chevron_right" /></q-item-section>
        </q-item>
      </q-list>
      <q-card-section>
        <p v-if="!characters.length">ยังไม่มีตัวละครในคลัง</p>
        <q-btn unelevated color="primary" icon="add" label="สร้างตัวละคร" @click="openCharacter()" />
      </q-card-section>
    </q-card>

    <q-form v-if="draft" class="character-editor" novalidate no-error-focus @submit="save" @validation-error="showInvalidField">
      <div class="editor-fields">
        <q-tabs v-model="editorTab" class="library-panel editor-tabs" dense align="left" no-caps
          active-color="primary" indicator-color="primary" aria-label="หมวดข้อมูลตัวละคร">
          <q-tab id="character-info-tab" name="info" label="ข้อมูลตัวละคร" aria-controls="character-info" />
          <q-tab id="character-skills-tab" name="skills" label="สกิล" aria-controls="character-skills" />
          <q-tab id="character-stats-tab" name="stats" label="สถานะ" aria-controls="character-stats" />
          <q-tab id="character-forms-tab" name="forms" label="ร่างแปลง" aria-controls="character-forms" />
        </q-tabs>

        <q-card v-show="editorTab === 'info'" id="character-info" class="library-panel" flat bordered
          role="tabpanel" aria-labelledby="character-info-tab" data-editor-tab="info">
          <q-card-section class="field-stack">
            <h2 class="text-h6 q-my-none">ข้อมูลตัวละคร</h2>
            <q-input v-model.trim="draft.name" outlined dense label="ชื่อตัวละคร" maxlength="60"
              :rules="[value => Boolean(value?.trim()) || 'กรุณาใส่ชื่อตัวละคร']" hide-bottom-space />
            <div class="field-grid">
              <q-input v-model.trim="draft.race" outlined dense label="เผ่าพันธุ์" maxlength="60" />
              <q-input v-model.trim="draft.characterClass" outlined dense label="คลาส" maxlength="80" />
              <q-input v-model.trim="draft.role" outlined dense label="บทบาทในปาร์ตี้" maxlength="80" />
              <q-input v-model.number="draft.level" outlined dense type="number" min="1" max="20" label="เลเวล"
                :rules="[value => optionalInteger(value, 1, 20)]" hide-bottom-space />
            </div>
            <q-file :model-value="null" outlined dense accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              label="อัปโหลดรูปตัวละคร" :disable="busy || reading" :loading="reading"
              @update:model-value="loadPortrait(draft, $event)" @rejected="error = 'กรุณาเลือกภาพ PNG, JPG หรือ WebP'" />
            <q-btn v-if="draft.portrait" flat dense no-caps label="เอารูปออก" class="justify-self-start"
              :disable="busy || reading" @click="draft.portrait = null" />
          </q-card-section>
        </q-card>

        <q-card v-show="editorTab === 'stats'" id="character-stats" class="library-panel" flat bordered
          role="tabpanel" aria-labelledby="character-stats-tab" data-editor-tab="stats">
            <q-card-section class="field-stack">
              <h2 class="text-h6 q-my-none">ค่าสถานะและสัมภาระ</h2>
              <div class="field-grid">
                <q-input v-for="stat in stats" :key="stat.key" v-model.number="draft.stats[stat.key]"
                  outlined dense type="number" :label="stat.label"
                  :rules="[value => optionalInteger(value)]" hide-bottom-space />
              </div>
              <div class="field-grid">
                <q-input v-for="ability in ABILITIES" :key="ability.key" v-model.number="draft.abilities[ability.key]"
                  outlined dense type="number" min="1" max="30" :label="ability.key.toUpperCase()"
                  :rules="[value => optionalInteger(value, 1, 30)]" hide-bottom-space />
              </div>
              <q-input v-model.trim="draft.proficiencies" outlined dense type="textarea" autogrow
                label="ความชำนาญและภาษา" maxlength="1200" />
              <q-input v-model.trim="draft.equipment" outlined dense type="textarea" autogrow label="สัมภาระ" maxlength="1200" />
              <q-input v-model.trim="draft.background" outlined dense type="textarea" autogrow label="ภูมิหลังตัวละคร" maxlength="2000" />
            </q-card-section>
        </q-card>

        <q-card v-show="editorTab === 'skills'" id="character-skills" class="library-panel" flat bordered
          role="tabpanel" aria-labelledby="character-skills-tab" data-editor-tab="skills">
          <q-card-section class="field-stack">
            <div class="row items-center justify-between q-gutter-xs">
              <h2 class="text-h6 q-my-none">สกิลของฉัน</h2>
              <q-btn outline dense no-caps color="primary" icon="add" label="เพิ่มสกิล"
                :disable="busy" @click="addSkill()" />
            </div>
            <section v-for="(skill, index) in draft.skills" :key="skill.id" class="skill-fields field-stack" :aria-label="`สกิลที่ ${index + 1}`">
              <div class="row items-start q-gutter-sm">
                <q-input v-model.trim="skill.name" class="col" outlined dense label="ชื่อสกิล" maxlength="60"
                  :rules="[value => Boolean(value?.trim()) || 'กรุณาใส่ชื่อสกิล']" hide-bottom-space />
                <q-btn flat round dense icon="close" color="negative" :aria-label="`ลบสกิลที่ ${index + 1}`"
                  :disable="busy" @click="draft.skills.splice(index, 1)" />
              </div>
              <q-input v-model.trim="skill.effect" outlined dense type="textarea" autogrow
                label="ผลของสกิล" maxlength="600" />
            </section>
          </q-card-section>
        </q-card>
        <q-card v-show="editorTab === 'forms'" id="character-forms" class="library-panel" flat bordered
          role="tabpanel" aria-labelledby="character-forms-tab" data-editor-tab="forms">
          <q-card-section class="field-stack">
            <div class="row items-center justify-between q-gutter-xs">
              <h2 class="text-h6 q-my-none">ร่างแปลง</h2>
              <q-btn outline dense no-caps color="primary" icon="add" label="เพิ่มร่าง"
                :disable="busy || reading || draft.forms.length >= MAX_CHARACTER_FORMS" @click="addForm" />
            </div>
            <p v-if="!draft.forms.length" class="text-dim q-ma-none">เพิ่มร่างแปลงได้สูงสุด {{ MAX_CHARACTER_FORMS }} ร่าง</p>
            <q-select v-else v-model="selectedFormId" :options="formOptions" emit-value map-options outlined dense label="เลือกร่างที่จะแก้ไข" />
            <q-tabs v-if="draft.forms.length" v-model="formTab" dense align="left" no-caps
              active-color="primary" indicator-color="primary" aria-label="หมวดข้อมูลร่างแปลง">
              <q-tab name="info" label="ข้อมูลร่าง" />
              <q-tab name="skills" label="สกิล" />
              <q-tab name="stats" label="สถานะ" />
            </q-tabs>
            <section v-for="form in draft.forms" v-show="selectedFormId === form.id" :key="form.id"
              :data-form-id="form.id" class="field-stack">
              <div v-show="formTab === 'info'" class="field-stack" data-form-tab="info">
              <q-input v-model.trim="form.name" outlined dense label="ชื่อร่าง" maxlength="60"
                :rules="[nameRequired]" hide-bottom-space />
              <div class="field-grid">
                <q-input v-model.trim="form.race" outlined dense label="เผ่าพันธุ์" maxlength="60" />
                <q-input v-model.trim="form.characterClass" outlined dense label="คลาส" maxlength="80" />
                <q-input v-model.trim="form.role" outlined dense label="บทบาทในปาร์ตี้" maxlength="80" />
                <q-input v-model.number="form.level" outlined dense type="number" min="1" max="20" label="เลเวลในโปรไฟล์ร่าง"
                  :rules="[value => optionalInteger(value, 1, 20)]" hide-bottom-space />
              </div>
              <q-file :model-value="null" outlined dense accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                label="อัปโหลดรูปร่างแปลง" :disable="busy || reading" :loading="reading"
                @update:model-value="loadPortrait(form, $event)" @rejected="error = 'กรุณาเลือกภาพ PNG, JPG หรือ WebP'" />
              <q-btn v-if="form.portrait" flat dense no-caps label="เอารูปออก" class="justify-self-start"
                :disable="busy || reading" @click="form.portrait = null" />
              </div>
              <div v-show="formTab === 'skills'" class="field-stack" data-form-tab="skills">
              <q-btn outline dense no-caps color="primary" icon="add" label="เพิ่มสกิลประจำร่าง" class="justify-self-start"
                :disable="busy || form.skills.length >= MAX_FORM_SKILLS" @click="addSkill(form)" />
              <div v-for="(skill, index) in form.skills" :key="skill.id" class="skill-fields field-stack">
                <div class="row items-start q-gutter-sm">
                  <q-input v-model.trim="skill.name" class="col" outlined dense label="ชื่อสกิลประจำร่าง" maxlength="60"
                    :rules="[nameRequired]" hide-bottom-space />
                  <q-btn flat round dense color="negative" icon="close" :aria-label="`ลบสกิลประจำร่างที่ ${index + 1}`"
                    :disable="busy" @click="form.skills.splice(index, 1)" />
                </div>
                <q-input v-model.trim="skill.effect" outlined dense type="textarea" autogrow label="ผลของสกิล" maxlength="600" />
                <div class="field-grid">
                  <q-select :model-value="skill.mode ?? 'support'" :options="FORM_SKILL_TYPES" emit-value map-options
                    outlined dense label="ประเภทสกิลบนโต๊ะ" @update:model-value="skill.mode = $event" />
                  <q-select :model-value="skill.tier ?? 1" :options="[1, 2, 3, 4, 5]"
                    outlined dense label="Tier" @update:model-value="skill.tier = $event" />
                  <q-input :model-value="skill.range ?? 6" outlined dense type="number" min="1" :max="MAX_SKILL_RANGE"
                    label="ระยะ (ช่อง)" :rules="[value => optionalInteger(value, 1, MAX_SKILL_RANGE)]" hide-bottom-space
                    @update:model-value="skill.range = Number($event) || undefined" />
                  <q-input :model-value="skill.radius ?? 0" outlined dense type="number" min="0" :max="MAX_SKILL_RADIUS"
                    label="รัศมี (0 = เป้าหมายเดียว)" :rules="[value => optionalInteger(value, 0, MAX_SKILL_RADIUS)]" hide-bottom-space
                    @update:model-value="skill.radius = Number($event)" />
                </div>
              </div>
              </div>
              <div v-show="formTab === 'stats'" class="field-stack" data-form-tab="stats">
                <p class="text-dim q-ma-none">ค่าที่ระบุจะใช้เมื่อแปลงร่างบนโต๊ะหลัง GM อนุมัติ ช่องที่เว้นว่างใช้ค่าจากกติกาปกติ</p>
                <div class="field-grid">
                  <q-input v-for="stat in stats" :key="stat.key" v-model.number="form.stats[stat.key]"
                    outlined dense type="number" :label="stat.label"
                    :rules="[value => optionalInteger(value)]" hide-bottom-space />
                </div>
                <div class="field-grid">
                  <q-input v-for="ability in ABILITIES" :key="ability.key" v-model.number="form.abilities[ability.key]"
                    outlined dense type="number" min="1" max="30" :label="ability.key.toUpperCase()"
                    :rules="[value => optionalInteger(value, 1, 30)]" hide-bottom-space />
                </div>
                <q-input v-model.trim="form.proficiencies" outlined dense type="textarea" autogrow label="ความชำนาญและภาษา" maxlength="1200" />
                <q-input v-model.trim="form.equipment" outlined dense type="textarea" autogrow label="สัมภาระ" maxlength="1200" />
                <q-input v-model.trim="form.background" outlined dense type="textarea" autogrow label="ภูมิหลังของร่าง" maxlength="2000" />
              </div>
              <q-btn flat dense no-caps color="negative" label="ลบร่างนี้" class="justify-self-start"
                :disable="busy || reading" @click="removeForm(form.id)" />
            </section>
          </q-card-section>
        </q-card>
        <div class="row justify-end q-gutter-sm">
          <q-btn v-if="draft.id" flat color="negative" label="ลบตัวละคร" :disable="busy || reading" @click="confirmRemove" />
          <q-btn unelevated color="primary" type="submit" label="บันทึกตัวละคร" :loading="busy" :disable="reading" />
        </div>
      </div>

      <aside aria-label="ตัวอย่างการ์ดตัวละคร" class="character-preview">
        <q-card class="library-panel preview-card" flat bordered>
          <CharacterPortrait class="card-portrait" :class="{ 'card-portrait-full': previewPortrait.portraitMode === 'full' }"
            :image="previewPortrait.portrait" :mode="previewPortrait.portraitMode" :crop="previewPortrait.crop"
            :interactive="Boolean(previewProfile.portrait) && !busy && !reading"
            :alt="draft.name ? `ภาพของ ${draft.name}` : 'รูปตัวละคร'"
            @update:crop="previewProfile.crop = $event" />
          <q-card-section v-if="previewProfile.portrait" class="field-stack portrait-tools">
            <q-btn-toggle v-model="previewProfile.portraitMode" dense no-caps unelevated toggle-color="primary"
              :disable="busy || reading" :options="portraitModes" aria-label="รูปแบบแสดงรูปตัวละคร" />
            <div v-if="previewProfile.portraitMode === 'head'" class="field-stack">
              <p class="text-caption text-dim q-ma-none">ลากรูปในกรอบเพื่อจัดตำแหน่ง</p>
              <div class="crop-fields">
                <label>ซูม
                  <input v-model.number="previewProfile.crop.zoom" type="range" min="1" max="5" step="0.05">
                </label>
                <label>เลื่อนซ้าย–ขวา
                  <input v-model.number="previewProfile.crop.x" type="range" min="0" max="100" step="any">
                </label>
                <label>เลื่อนขึ้น–ลง
                  <input v-model.number="previewProfile.crop.y" type="range" min="0" max="100" step="any">
                </label>
              </div>
            </div>
          </q-card-section>
          <q-card-section class="field-stack">
            <h2 class="font-title text-h5 q-my-none">{{ draft.name || 'ตัวละครใหม่' }}</h2>
            <p v-if="previewForm?.name" class="text-primary q-ma-none">{{ previewForm.name }}</p>
            <p v-if="characterSummary(previewProfile)" class="text-dim q-ma-none">{{ characterSummary(previewProfile) }}</p>
            <p v-if="previewProfile.role" class="q-ma-none">{{ previewProfile.role }}</p>
            <dl v-if="statPreview.length" class="stat-preview">
              <div v-for="stat in statPreview" :key="stat.label">
                <dt>{{ stat.label }}</dt><dd>{{ stat.value }}</dd>
              </div>
            </dl>
            <section v-for="skill in namedSkills" :key="skill.id" class="card-skill">
              <h3 class="text-subtitle2 q-my-none">{{ skill.name }}</h3>
              <p v-if="skill.effect" class="q-ma-none prewrap">{{ skill.effect }}</p>
            </section>
            <section v-for="detail in cardNotes" :key="detail.key" class="card-skill">
              <h3 class="text-subtitle2 q-my-none">{{ detail.label }}</h3>
              <p class="q-ma-none prewrap">{{ detail.value }}</p>
            </section>
          </q-card-section>
        </q-card>
      </aside>
    </q-form>
  </q-page>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, toRaw } from 'vue'
import { useQuasar } from 'quasar'
import CharacterPortrait from '@/components/CharacterPortrait.vue'
import { listCharacters, removeCharacter, saveCharacter } from '@/game/characterLibrary.js'
import { ABILITIES } from '@/game/rules.js'
import { CHARACTER_CARD_STATS as stats, FORM_SKILL_TYPES, MAX_CHARACTER_FORMS, MAX_FORM_SKILLS, MAX_SKILL_RANGE, MAX_SKILL_RADIUS } from '@/game/characterForms.js'

const portraitModes = [
  { label: 'ภาพเต็ม', value: 'full' },
  { label: 'ซูมและครอป', value: 'head' }
]
const $q = useQuasar()
const characters = ref([])
const draft = ref(null)
const editorTab = ref('info')
const selectedFormId = ref(null)
const formTab = ref('info')
const error = ref('')
const busy = ref(true)
const reading = ref(false)
const heading = computed(() => {
  if (!draft.value) return 'ตัวละครของฉัน'
  return draft.value.id ? 'ข้อมูลตัวละคร' : 'สร้างตัวละคร'
})
const formOptions = computed(() => draft.value?.forms.map((form, index) => ({
  label: form.name || `ร่างที่ ${index + 2}`, value: form.id
})) ?? [])
const previewForm = computed(() => editorTab.value === 'forms'
  ? draft.value?.forms.find(form => form.id === selectedFormId.value) : null)
const previewPortrait = computed(() => previewForm.value?.portrait ? previewForm.value : draft.value)
const previewProfile = computed(() => previewForm.value ?? draft.value)
const namedSkills = computed(() => (previewForm.value ?? draft.value)?.skills.filter(skill => skill.name) ?? [])
const cardNotes = computed(() => [
  { key: 'proficiencies', label: 'ความชำนาญและภาษา' },
  { key: 'equipment', label: 'สัมภาระ' },
  { key: 'background', label: 'ภูมิหลังตัวละคร' }
].map(detail => ({ ...detail, value: previewProfile.value?.[detail.key] })).filter(detail => detail.value))
const statPreview = computed(() => {
  const profile = previewProfile.value
  if (!profile) return []
  return [
    ...stats.map(stat => ({ label: stat.label, value: profile.stats[stat.key] })),
    ...ABILITIES.map(({ key }) => ({ label: key.toUpperCase(), value: profile.abilities[key] }))
  ].filter(({ value }) => typeof value === 'number' && Number.isFinite(value))
})

function characterSummary(character) {
  const { race, characterClass, level } = character
  return [race, characterClass, level && `เลเวล ${level}`].filter(Boolean).join(' · ')
}

function openCharacter(character) {
  const skills = character?.skills ?? character?.actions
    ?.filter(action => action.custom && action.name)
    .map(action => ({ id: action.id, name: action.name, effect: '' })) ?? []
  draft.value = {
    id: '', name: '', race: '', characterClass: '', role: '', level: null,
    portrait: null, portraitMode: 'full', proficiencies: '', equipment: '', background: '',
    ...character,
    stats: { ...character?.stats },
    abilities: { ...character?.abilities },
    crop: { x: 50, y: 20, zoom: 1, ...character?.crop },
    skills: skills.map(skill => ({ ...skill })),
    forms: (character?.forms ?? []).map(form => ({
      ...form, stats: { ...form.stats }, abilities: { ...form.abilities },
      crop: { ...form.crop }, skills: form.skills.map(skill => ({ ...skill }))
    }))
  }
  editorTab.value = 'info'
  formTab.value = 'info'
  selectedFormId.value = draft.value.forms[0]?.id ?? null
  error.value = ''
}

function optionalInteger(value, min, max) {
  if (value === '' || value == null) return true
  if (min === undefined) return Number.isInteger(Number(value)) || 'กรุณากรอกเป็นจำนวนเต็ม'
  return (Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max)
    || `กรุณากรอกจำนวนเต็มระหว่าง ${min}–${max}`
}

async function showInvalidField(field) {
  const element = field?.$el
  const tab = element?.closest('[data-editor-tab]')?.dataset.editorTab
  const formId = element?.closest('[data-form-id]')?.dataset.formId
  const formSection = element?.closest('[data-form-tab]')?.dataset.formTab
  if (tab) editorTab.value = tab
  if (formId) selectedFormId.value = formId
  if (formSection) formTab.value = formSection
  await nextTick()
  field?.focus?.()
}

function closeCharacter() {
  draft.value = null
  error.value = ''
}

function makeId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
}

const nameRequired = value => Boolean(value?.trim()) || 'กรุณาใส่ชื่อ'

function addSkill(target = draft.value) {
  target.skills.push({ id: makeId(), name: '', effect: '' })
}

function addForm() {
  if (draft.value.forms.length >= MAX_CHARACTER_FORMS) return
  const id = makeId()
  draft.value.forms.push({
    id, name: `ร่างที่ ${draft.value.forms.length + 2}`, race: '', characterClass: '', role: '', level: null,
    stats: {}, abilities: {}, proficiencies: '', equipment: '', background: '',
    portrait: null, portraitMode: 'full', crop: { x: 50, y: 20, zoom: 1 }, skills: []
  })
  selectedFormId.value = id
  formTab.value = 'info'
}

function removeForm(id) {
  draft.value.forms = draft.value.forms.filter(form => form.id !== id)
  selectedFormId.value = draft.value.forms[0]?.id ?? null
}

async function loadPortrait(target, file) {
  if (!file || reading.value || busy.value) return
  error.value = ''
  reading.value = true
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      error.value = 'ใช้ภาพ PNG, JPG หรือ WebP ขนาดไม่เกิน 10 MB'
      return
    }
    const bitmap = await createImageBitmap(file)
    const { width, height } = bitmap
    bitmap.close()
    if (width > 8192 || height > 8192) {
      error.value = 'ความกว้างและความสูงของรูปต้องไม่เกิน 8192 พิกเซล'
      return
    }
    target.portrait = file
    target.crop = { x: 50, y: 20, zoom: 1 }
  } catch {
    error.value = 'เปิดรูปตัวละครไม่ได้'
  } finally {
    reading.value = false
  }
}

function sortedCharacters(items) {
  return items.sort((left, right) => left.name.localeCompare(right.name, 'th'))
}

onMounted(async () => {
  try {
    characters.value = sortedCharacters(await listCharacters())
  } catch {
    error.value = 'เปิดคลังตัวละครไม่ได้'
  } finally {
    busy.value = false
  }
})

async function save() {
  if (!draft.value || busy.value || reading.value) return
  busy.value = true
  error.value = ''
  const character = {
    ...draft.value,
    id: draft.value.id || makeId(),
    stats: { ...draft.value.stats },
    abilities: { ...draft.value.abilities },
    crop: { ...draft.value.crop },
    skills: draft.value.skills.map(skill => ({ ...skill })),
    forms: draft.value.forms.map(form => ({
      ...form, stats: { ...form.stats }, abilities: { ...form.abilities },
      crop: { ...form.crop }, skills: form.skills.map(skill => ({ ...skill }))
    }))
  }
  // IndexedDB cannot clone Vue proxies in legacy sprite records.
  if (character.actions) character.actions = toRaw(character.actions)
  try {
    await saveCharacter(character)
    characters.value = sortedCharacters([...characters.value.filter(item => item.id !== character.id), character])
    closeCharacter()
    $q.notify({ type: 'positive', message: 'บันทึกตัวละครแล้ว' })
  } catch {
    error.value = 'บันทึกตัวละครไม่ได้ กรุณาตรวจสอบพื้นที่จัดเก็บหรือสิทธิ์ของเบราว์เซอร์'
  } finally {
    busy.value = false
  }
}

function confirmRemove() {
  const { id, name } = draft.value
  $q.dialog({
    title: 'ลบตัวละคร',
    message: `ลบ «${name}» ออกจากคลังในเครื่องนี้หรือไม่?`,
    cancel: { label: 'ยกเลิก', flat: true },
    ok: { label: 'ลบตัวละคร', color: 'negative', flat: true }
  }).onOk(async () => {
    busy.value = true
    try {
      await removeCharacter(id)
      characters.value = characters.value.filter(character => character.id !== id)
      closeCharacter()
    } catch {
      error.value = 'ลบตัวละครไม่ได้'
    } finally {
      busy.value = false
    }
  })
}
</script>

<style scoped>
.library-panel { background: #1d1712; border-color: #69482f; }
.library-avatar { width: 44px; height: 44px; border-radius: 50%; }
.character-editor { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; }
.editor-fields, .field-stack { display: grid; gap: 12px; min-width: 0; }
.editor-fields { align-content: start; }
.editor-tabs { height: 48px; border: 1px solid #69482f; border-radius: 6px; }
.field-grid, .crop-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.crop-fields label { display: grid; }
.crop-fields input { width: 100%; accent-color: var(--dawn-gold); }
.justify-self-start { justify-self: start; }
.character-preview { align-self: start; min-width: 0; }
.preview-card { overflow: hidden; overflow-wrap: anywhere; }
.card-portrait { width: min(248px, 100%); aspect-ratio: 1; margin: 12px auto 0; border-radius: 8px; }
.card-portrait-full { width: 100%; margin-top: 0; border-radius: 0; height: clamp(200px, 28vw, 380px); }
.portrait-tools { border-bottom: 1px solid var(--dawn-line); }
.portrait-tools .q-btn-toggle { justify-self: start; }
.skill-fields, .card-skill { padding-top: 12px; border-top: 1px solid var(--dawn-line); }
.stat-preview { display: flex; flex-wrap: wrap; gap: 8px 14px; margin: 0; }
.stat-preview dt { color: var(--dawn-text-dim); }
.stat-preview dd { margin: 0; font-weight: 600; }
@media (max-width: 720px) {
  .character-editor { grid-template-columns: minmax(0, 1fr); }
}
</style>

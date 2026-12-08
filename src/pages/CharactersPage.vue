<template>
  <q-page class="dawn-library-page">
    <header class="q-mb-lg">
      <q-btn v-if="draft" flat no-caps icon="arrow_back" label="กลับไปรายการตัวละคร"
        :disable="busy || reading" @click="closeCharacter" />
      <q-btn v-else flat no-caps icon="arrow_back" label="กลับ" to="/" />
      <h1 class="font-title text-h3 q-my-md">{{ heading }}</h1>
      <p v-if="draft">นำเข้า Sprite Sheet ของคุณ แล้วบันทึกตัวละครไว้ในเครื่องนี้</p>
    </header>

    <q-banner v-if="error" rounded class="bg-negative text-white q-mb-md" role="alert">{{ error }}</q-banner>
    <div>
      <div v-if="!draft && busy" class="q-pa-lg text-center" role="status">
        <q-spinner color="primary" size="24px" aria-hidden="true" /> กำลังโหลดตัวละคร
      </div>
      <q-card v-else-if="!draft && !error" class="library-panel" flat bordered>
        <q-list v-if="characters.length" separator>
          <q-item v-for="character in characters" :key="character.id" clickable
            @click="openCharacter(character)">
            <q-item-section avatar><q-icon name="person" /></q-item-section>
            <q-item-section>{{ character.name }}</q-item-section>
            <q-item-section side><q-icon name="chevron_right" /></q-item-section>
          </q-item>
        </q-list>
        <q-card-section>
          <p v-if="!characters.length">ยังไม่มีตัวละครในคลัง</p>
          <q-btn unelevated color="primary" icon="add" label="สร้างตัวละคร" @click="openCharacter()" />
        </q-card-section>
      </q-card>

      <q-card v-if="draft" class="library-panel" flat bordered>
        <q-form @submit="save">
          <q-card-section class="column q-gutter-md">
            <q-input v-model="draft.name" outlined label="ชื่อตัวละคร" maxlength="60"
              :rules="[value => Boolean(value?.trim()) || 'กรุณาใส่ชื่อตัวละคร']" />
            <div>
              <h2 class="text-h6 q-my-none">ท่าทางและสกิล</h2>
              <p class="q-mb-none">ใช้ PNG หนึ่งไฟล์ต่อท่า ช่องทุกช่องต้องมีขนาดเท่ากัน เรียงเฟรมจากซ้ายไปขวาแล้วต่อแถวถัดไป</p>
            </div>
            <div class="row q-gutter-xs" role="group" aria-label="เลือกท่าทาง">
              <q-btn v-for="action in draft.actions" :key="action.id" no-caps
                :outline="selected !== action.id" :unelevated="selected === action.id"
                :color="selected === action.id ? 'primary' : 'grey-5'"
                :icon="action.sheet ? 'check' : undefined"
                :aria-pressed="selected === action.id"
                :label="action.name || 'พลังพิเศษ'" @click="selected = action.id" />
              <q-btn flat no-caps color="primary" icon="add" label="เพิ่มพลังพิเศษ" @click="addSkill" />
            </div>

            <div :key="active.id" class="animation-layout">
              <div class="column q-gutter-sm">
                <q-input v-if="active.custom" v-model="active.name" outlined dense label="ชื่อสกิลหรือท่าไม้ตาย" maxlength="60" />
                <q-file :model-value="null" outlined dense accept=".png,image/png"
                  label="เลือกไฟล์ PNG" :disable="reading"
                  @update:model-value="loadSheet(active, $event)" @rejected="error = 'กรุณาเลือกไฟล์ PNG'">
                  <template #prepend><q-icon name="image" /></template>
                </q-file>
                <div v-if="active.sheet" class="text-caption">{{ active.sheet.name }} · {{ active.width }} × {{ active.height }} px</div>
                <div class="animation-fields">
                  <q-input v-model.number="active.columns" type="number" min="1" max="256" outlined dense label="คอลัมน์" />
                  <q-input v-model.number="active.rows" type="number" min="1" max="256" outlined dense label="แถว" />
                  <q-input v-model.number="active.frames" type="number" min="1" max="256" outlined dense label="เฟรมที่ใช้" />
                  <q-input v-model.number="active.fps" type="number" min="1" max="30" outlined dense label="เฟรม/วินาที" />
                </div>
                <div v-if="active.sheet && !validGrid(active)" class="text-negative" role="status">
                  จำนวนแถวและคอลัมน์ต้องหารขนาดภาพลงตัว เฟรมที่ใช้ต้องไม่เกินจำนวนช่อง (สูงสุด 256 เฟรม) และความเร็วต้องอยู่ระหว่าง 1–30 เฟรม/วินาที
                </div>
                <div class="row q-gutter-xs">
                  <q-btn v-if="active.sheet" flat no-caps label="เอาภาพออก" :disable="reading" @click="active.sheet = null" />
                  <q-btn v-if="active.custom" flat no-caps color="negative" label="ลบพลังพิเศษ" :disable="reading" @click="removeSkill" />
                </div>
              </div>
              <div class="preview column items-center justify-center" aria-label="ตัวอย่างแอนิเมชัน">
                <div v-if="previewStyle" class="sprite" :style="previewStyle" aria-hidden="true" />
                <span v-else class="text-grey-5">ตัวอย่างแอนิเมชัน</span>
                <q-btn v-if="previewStyle" flat dense no-caps color="primary" class="q-mt-sm"
                  :icon="playing ? 'pause' : 'play_arrow'" :label="playing ? 'หยุดตัวอย่าง' : 'เล่นตัวอย่าง'"
                  @click="playing = !playing" />
              </div>
            </div>
          </q-card-section>
          <q-card-actions align="right" class="q-pa-md">
            <q-btn v-if="saved" flat color="negative" label="ลบตัวละคร" :disable="busy || reading" @click="confirmRemove" />
            <q-btn unelevated color="primary" type="submit" label="บันทึกตัวละคร" :loading="busy" :disable="reading" />
          </q-card-actions>
        </q-form>
      </q-card>
    </div>
  </q-page>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { listCharacters, removeCharacter, saveCharacter } from '@/game/characterLibrary.js'

const standardActions = [
  ['idle', 'ยืนนิ่ง'],
  ['walk', 'เดิน'],
  ['attack', 'โจมตี'],
  ['hit', 'โดนโจมตี'],
  ['status', 'ติดสถานะ'],
  ['unconscious', 'สลบ'],
  ['dead', 'ตาย']
]

const $q = useQuasar()
const characters = ref([])
const draft = ref(null)
const selected = ref('idle')
const active = computed(() => draft.value?.actions.find(action => action.id === selected.value) ?? draft.value?.actions[0])
const saved = computed(() => Boolean(draft.value?.id))
const heading = computed(() => {
  if (!draft.value) return 'ตัวละครของฉัน'
  return saved.value ? 'ข้อมูลตัวละคร' : 'สร้างตัวละคร'
})
const error = ref('')
const busy = ref(true)
const reading = ref(false)
const imageUrl = ref('')
const frame = ref(0)
const playing = ref(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)

function actionTemplate(id, name, custom = false) {
  return { id, name, custom, sheet: null, width: 0, height: 0, columns: 1, rows: 1, frames: 1, fps: 8 }
}

function newCharacter() {
  return { id: '', name: '', actions: standardActions.map(([id, name]) => actionTemplate(id, name)) }
}

function openCharacter(character) {
  draft.value = character
    ? { ...character, actions: character.actions.map(action => ({ ...action })) }
    : newCharacter()
  selected.value = 'idle'
  error.value = ''
}

function closeCharacter() {
  draft.value = null
  error.value = ''
}

function makeId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
}

function addSkill() {
  const id = makeId()
  draft.value.actions.push(actionTemplate(id, '', true))
  selected.value = id
}

function removeSkill() {
  const removedId = active.value.id
  selected.value = 'idle'
  draft.value.actions = draft.value.actions.filter(action => action.id !== removedId)
}

function inRange(value, max) {
  return Number.isInteger(value) && value >= 1 && value <= max
}

function validGrid({ width, height, columns, rows, frames, fps }) {
  return inRange(columns, 256) && inRange(rows, 256) && width % columns === 0 &&
    height % rows === 0 && inRange(frames, Math.min(256, columns * rows)) && inRange(fps, 30)
}

async function loadSheet(action, file) {
  if (!file) return
  error.value = ''
  reading.value = true
  try {
    const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    if (file.size > 10 * 1024 * 1024 || signature.join(',') !== '137,80,78,71,13,10,26,10') {
      throw new Error('กรุณาใช้ไฟล์ PNG ขนาดไม่เกิน 10 MB')
    }
    const bitmap = await createImageBitmap(file)
    const { width, height } = bitmap
    bitmap.close()
    if (width > 8192 || height > 8192) throw new Error('ความกว้างและความสูงต้องไม่เกิน 8192 px')
    Object.assign(action, { sheet: file, width, height })
  } catch (failure) {
    error.value = failure.name === 'Error' ? failure.message : 'เปิดภาพ PNG นี้ไม่ได้'
  } finally {
    reading.value = false
  }
}

watch(() => active.value?.sheet, (sheet, _, onCleanup) => {
  const url = sheet ? URL.createObjectURL(sheet) : ''
  imageUrl.value = url
  if (url) onCleanup(() => URL.revokeObjectURL(url))
}, { immediate: true })

watch([active, imageUrl, () => active.value?.frames, () => active.value?.fps, playing], ([action, url, frames, fps, isPlaying], previous, onCleanup) => {
  if (action !== previous[0] || url !== previous[1] || frames !== previous[2]) frame.value = 0
  if (!action || !url || !isPlaying || !inRange(fps, 30) || !inRange(frames, 256)) return
  const timer = setInterval(() => {
    frame.value = (frame.value + 1) % frames
  }, 1000 / fps)
  onCleanup(() => clearInterval(timer))
})

const previewStyle = computed(() => {
  const action = active.value
  if (!action || !imageUrl.value || !validGrid(action)) return null
  const { columns, rows, width, height } = action
  const scale = Math.min(176 / (width / columns), 176 / (height / rows))
  return {
    width: `${width / columns * scale}px`,
    height: `${height / rows * scale}px`,
    backgroundImage: `url("${imageUrl.value}")`,
    backgroundSize: `${width * scale}px ${height * scale}px`,
    backgroundPosition: `${-(frame.value % columns) * width / columns * scale}px ${-Math.floor(frame.value / columns) * height / rows * scale}px`
  }
})

onMounted(async () => {
  try {
    characters.value = await listCharacters()
  } catch {
    error.value = 'เปิดคลังตัวละครไม่ได้'
  } finally {
    busy.value = false
  }
})

async function save() {
  if (!draft.value || busy.value || reading.value) return
  const invalid = draft.value.actions.find(action => !action.name.trim() || !action.sheet || !validGrid(action))
  if (invalid) {
    selected.value = invalid.id
    error.value = `ตรวจสอบชื่อ ไฟล์ PNG และการตั้งค่าเฟรมของท่า «${invalid.name || 'พลังพิเศษ'}»`
    return
  }
  busy.value = true
  error.value = ''
  const character = {
    id: draft.value.id || makeId(),
    name: draft.value.name.trim(),
    actions: draft.value.actions.map(action => ({ ...action, name: action.name.trim() }))
  }
  try {
    await saveCharacter(character)
    characters.value = [...characters.value.filter(item => item.id !== character.id), character]
      .sort((left, right) => left.name.localeCompare(right.name, 'th'))
    closeCharacter()
    $q.notify({ type: 'positive', message: 'บันทึกตัวละครแล้ว' })
  } catch {
    error.value = 'บันทึกตัวละครไม่ได้ กรุณาตรวจสอบพื้นที่จัดเก็บหรือสิทธิ์ของเบราว์เซอร์'
  } finally {
    busy.value = false
  }
}

function confirmRemove() {
  const { id } = draft.value
  $q.dialog({
    title: 'ลบตัวละคร',
    message: `ลบ «${draft.value.name}» ออกจากคลังในเครื่องนี้หรือไม่?`,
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
.animation-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(198px, .65fr); gap: 16px; }
.animation-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.preview { min-height: 228px; border: 1px solid #69482f; border-radius: 8px; background: #13100d; }
.sprite { background-repeat: no-repeat; image-rendering: pixelated; }
@media (max-width: 760px) {
  .animation-layout { grid-template-columns: minmax(0, 1fr); }
}
</style>

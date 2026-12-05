<template>
  <div class="q-gutter-y-sm">
    <!-- SPAWN -->
    <q-expansion-item default-opened dense icon="pest_control" label="เรียกศัตรู / NPC" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-btn-toggle v-model="spawnKind" spread dense no-caps unelevated toggle-color="primary" color="dark"
          :options="[{ label: 'มอนสเตอร์', value: 'monster' }, { label: 'NPC จากนิยาย', value: 'npc' }, { label: 'กำหนดเอง', value: 'custom' }]" />

        <q-select v-if="spawnKind === 'monster'" v-model="monsterId" :options="monsterOptions" dense outlined dark emit-value map-options label="มอนสเตอร์" />
        <q-select v-if="spawnKind === 'npc'" v-model="npcId" :options="npcOptions" dense outlined dark emit-value map-options use-input label="ตัวละคร" @filter="filterNpc" />
        <div v-if="spawnKind === 'custom'" class="row q-col-gutter-xs">
          <q-input v-model="custom.name" class="col-12" dense outlined dark label="ชื่อ" maxlength="40" />
          <q-input v-model.number="custom.hp" class="col-3" dense outlined dark type="number" label="HP" />
          <q-input v-model.number="custom.ac" class="col-3" dense outlined dark type="number" label="AC" />
          <q-input v-model.number="custom.atk" class="col-3" dense outlined dark type="number" label="โจมตี+" />
          <q-input v-model="custom.dmg" class="col-3" dense outlined dark label="ดาเมจ" />
        </div>

        <div v-if="preview" class="text-caption text-dim">
          Rank {{ preview.rank }} · HP {{ preview.hp }} · AC {{ preview.ac }} · โจมตี {{ fmtMod(preview.atk) }} · {{ preview.dmg }}
          <span v-if="preview.note"><br>{{ preview.note }}</span>
        </div>

        <div class="row q-col-gutter-xs items-center">
          <q-input v-model.number="count" class="col-4" dense outlined dark type="number" min="1" max="10" label="จำนวน" />
          <q-toggle v-model="hidden" class="col" dense label="ซ่อนจากผู้เล่น" />
        </div>
        <q-btn unelevated color="deep-orange-9" icon="add_location" label="วางบนแผนที่" no-caps class="full-width" :disable="!preview" @click="spawn" />
      </div>
    </q-expansion-item>

    <!-- SCENE -->
    <q-expansion-item dense icon="theaters" label="ฉาก & เล่าเรื่อง" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-select v-model="scene.islandId" :options="islandOptions" dense outlined dark emit-value map-options clearable label="ดินแดน" @update:model-value="onIsland" />
        <q-input v-model="scene.title" dense outlined dark label="ชื่อฉาก" maxlength="80" />
        <q-input v-model="scene.text" type="textarea" autogrow dense outlined dark label="บรรยายฉาก" maxlength="3000" />
        <q-btn unelevated color="purple-8" icon="campaign" label="ประกาศฉาก" no-caps class="full-width" @click="$emit('act', 'scene:set', { ...scene, theme: mapTheme })" />
        <q-input v-model="narration" dense outlined dark label="บรรยายสั้น (Enter เพื่อส่ง)" maxlength="2000" @keyup.enter="narrate" />
        <q-btn flat dense no-caps icon="lightbulb" label="สุ่มไอเดียจากความขัดแย้งของดินแดน" class="full-width" @click="suggest" />
      </div>
    </q-expansion-item>

    <!-- MAP -->
    <q-expansion-item dense icon="grid_on" label="แผนที่" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-select v-model="mapTheme" :options="themeOptions" dense outlined dark emit-value map-options label="ธีม" @update:model-value="$emit('act', 'map:set', { theme: $event })" />
        <div class="row q-col-gutter-xs">
          <q-input v-model.number="mapSize.cols" class="col" dense outlined dark type="number" label="กว้าง (ช่อง)" />
          <q-input v-model.number="mapSize.rows" class="col" dense outlined dark type="number" label="สูง (ช่อง)" />
          <div class="col-auto"><q-btn dense unelevated color="primary" icon="check" @click="$emit('act', 'map:set', mapSize)" /></div>
        </div>
      </div>
    </q-expansion-item>

    <!-- PARTY MGMT -->
    <q-expansion-item dense icon="military_tech" label="พัก / ค่าประสบการณ์" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <div class="row q-col-gutter-xs">
          <div class="col"><q-btn unelevated dense color="teal-8" icon="coffee" label="พักสั้น" no-caps class="full-width" @click="$emit('act', 'rest', { type: 'short' })" /></div>
          <div class="col"><q-btn unelevated dense color="teal-9" icon="bedtime" label="พักยาว" no-caps class="full-width" @click="$emit('act', 'rest', { type: 'long' })" /></div>
        </div>
        <q-btn unelevated dense color="amber-9" icon="star" no-caps class="full-width" :disable="!room.pendingXp" :label="`แจก XP จากศัตรูที่ล้ม (${room.pendingXp})`" @click="$emit('act', 'xp:award', {})" />
        <div class="row q-col-gutter-xs items-center">
          <q-input v-model.number="xpAmount" class="col" dense outlined dark type="number" label="XP เพิ่ม (หารเท่ากัน)" />
          <div class="col-auto"><q-btn dense unelevated color="amber-9" icon="add" @click="$emit('act', 'xp:award', { amount: xpAmount })" /></div>
        </div>
      </div>
    </q-expansion-item>

    <!-- ROOM -->
    <q-expansion-item dense icon="save" label="ห้อง & เซฟแคมเปญ" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <div class="row q-col-gutter-xs">
          <div class="col"><q-btn outline dense color="primary" icon="download" label="เซฟลงไฟล์" no-caps class="full-width" @click="$emit('export')" /></div>
          <div class="col"><q-btn outline dense color="primary" icon="upload" label="โหลดไฟล์" no-caps class="full-width" @click="fileRef.click()" /></div>
        </div>
        <input ref="fileRef" type="file" accept=".json,application/json" hidden @change="onFile">
        <OnlineLinkCard />
        <q-list dense bordered class="rounded-borders">
          <q-item-label header class="q-py-xs">ผู้เล่น</q-item-label>
          <q-item v-for="p in players" :key="p.id">
            <q-item-section avatar><q-icon :name="p.connected ? 'circle' : 'radio_button_unchecked'" :color="p.connected ? 'positive' : 'grey'" size="12px" /></q-item-section>
            <q-item-section>{{ p.name }} <span v-if="p.id === room.gmId" class="text-primary">(GM)</span></q-item-section>
            <q-item-section v-if="p.id !== room.gmId" side>
              <q-btn flat dense size="sm" icon="workspace_premium" @click="$emit('act', 'gm:transfer', { playerId: p.id })"><q-tooltip>มอบสิทธิ์ GM</q-tooltip></q-btn>
            </q-item-section>
          </q-item>
        </q-list>
      </div>
    </q-expansion-item>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import { MONSTER_RANKS, MAP_THEMES, ISLAND_THEME, monsterStats, npcRank, fmtMod } from '@/game/rules.js'
import { isValidDice } from '@/game/dice.js'
import OnlineLinkCard from '@/components/OnlineLinkCard.vue'

const props = defineProps({ room: { type: Object, required: true } })
const emit = defineEmits(['act', 'export', 'import'])
const data = useDataStore()

const spawnKind = ref('monster')
const monsterId = ref(data.monsters[0]?.id ?? null)
const npcId = ref(null)
const custom = reactive({ name: 'โจรสลัด', hp: 20, ac: 13, atk: 4, dmg: '1d8+2' })
const count = ref(1)
const hidden = ref(false)
const npcFilter = ref('')
const narration = ref('')
const xpAmount = ref(100)
const fileRef = ref(null)
const scene = reactive({ title: props.room.scene.title, text: props.room.scene.text, islandId: props.room.scene.islandId })
const mapTheme = ref(props.room.map.theme)
const mapSize = reactive({ cols: props.room.map.cols, rows: props.room.map.rows })
watch(() => props.room.map, m => { mapTheme.value = m.theme; mapSize.cols = m.cols; mapSize.rows = m.rows }, { deep: true })

const monsterOptions = computed(() => data.monstersByRank.map(m => ({ label: `${splitName(m.name).th} · ${m.rank}`, value: m.id })))
const npcOptions = computed(() => data.characters
  .filter(c => !npcFilter.value || c.name.toLowerCase().includes(npcFilter.value))
  .map(c => ({ label: `${splitName(c.name).th} · ${c.role}`, value: c.id })))
const islandOptions = computed(() => data.islands.map(i => ({ label: splitName(i.name).th, value: i.id })))
const themeOptions = Object.entries(MAP_THEMES).map(([value, t]) => ({ label: t.th, value }))
const players = computed(() => Object.values(props.room.players))

function filterNpc (val, update) { update(() => { npcFilter.value = val.toLowerCase() }) }

const preview = computed(() => {
  if (spawnKind.value === 'monster') {
    const m = data.monsterById[monsterId.value]
    if (!m) return null
    const s = monsterStats(m)
    return { name: splitName(m.name).th, refId: m.id, kind: 'monster', ...s, note: m.abilities }
  }
  if (spawnKind.value === 'npc') {
    const c = data.characterById[npcId.value]
    if (!c) return null
    const rank = npcRank(c.role)
    return { name: splitName(c.name).th, refId: c.id, kind: 'npc', rank, ...MONSTER_RANKS[rank], note: c.abilities }
  }
  if (!custom.name || !isValidDice(custom.dmg)) return null
  return { name: custom.name, kind: 'monster', rank: 1, hp: custom.hp, ac: custom.ac, atk: custom.atk, dmg: custom.dmg, xp: Math.round(custom.hp * 5) }
})

function spawn () {
  const p = preview.value
  emit('act', 'token:spawn', {
    kind: p.kind, name: p.name, refId: p.refId, rank: p.rank, hp: p.hp, ac: p.ac, atk: p.atk, dmg: p.dmg, xp: p.xp,
    count: count.value, hidden: hidden.value, x: 1, y: 1
  })
}

function onIsland (id) {
  const isl = data.islandById[id]
  if (!isl) return
  mapTheme.value = ISLAND_THEME[id] ?? mapTheme.value
  if (!scene.title || scene.title === 'บทนำ') scene.title = splitName(isl.name).th
  if (!scene.text) scene.text = isl.theme
}

function narrate () {
  if (!narration.value.trim()) return
  emit('act', 'narrate', { text: narration.value })
  narration.value = ''
}

function suggest () {
  const isl = data.islandById[scene.islandId] ?? data.islands[Math.floor(Math.random() * data.islands.length)]
  const fac = data.factions[Math.floor(Math.random() * data.factions.length)]
  const mon = data.monsters[Math.floor(Math.random() * data.monsters.length)]
  narration.value = `ที่ ${splitName(isl.name).th}: ${isl.conflict} — มีข่าวลือว่า ${splitName(fac.name).th} กำลังเคลื่อนไหว และพบร่องรอยของ ${splitName(mon.name).th} ใกล้ ๆ`
}

async function onFile (e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    emit('import', JSON.parse(await file.text()))
  } catch {
    emit('import', null)
  }
}
</script>

<template>
  <q-page class="q-pa-md">
    <div class="row items-center q-mb-md q-col-gutter-sm">
      <div class="col-12 col-md">
        <div class="text-h5 font-title">คลังข้อมูลโลก</div>
        <div class="text-dim">ข้อมูลจาก Novel Master Bible — แก้ในชีตแล้วกด ⟳ เพื่ออัปเดต</div>
      </div>
      <div class="col-12 col-md-4">
        <q-input v-model="search" dense outlined dark clearable placeholder="ค้นหา..." debounce="150">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
    </div>

    <q-tabs v-model="tab" dense align="left" active-color="primary" indicator-color="primary" class="q-mb-md" outside-arrows mobile-arrows>
      <q-tab v-for="t in tabs" :key="t.key" :name="t.key" :label="`${t.label} (${data[t.key].length})`" :icon="t.icon" no-caps />
    </q-tabs>

    <div v-if="tab === 'skills'" class="row q-gutter-sm q-mb-md">
      <q-btn-toggle
        v-model="skillSource" dense no-caps unelevated toggle-color="primary" color="dark"
        :options="[{ label: 'ทุกสาย', value: null }, ...data.powerSources.map(p => ({ label: splitName(p.name).th, value: p.id }))]"
      />
    </div>

    <div class="row q-col-gutter-md">
      <div v-for="row in rows" :key="row.id" class="col-12 col-sm-6 col-lg-4">
        <q-card class="dawn-panel full-height">
          <q-card-section class="q-pb-xs">
            <div class="row items-start no-wrap">
              <div class="col">
                <div class="text-caption text-primary">{{ row.id }}</div>
                <div class="text-subtitle1 text-weight-bold">{{ splitName(row.name).th }}</div>
                <div class="text-caption text-dim">{{ splitName(row.name).en }}</div>
              </div>
              <q-badge v-if="current.badge" :color="current.badgeColor?.(row) ?? 'grey-8'" class="q-ml-sm">{{ current.badge(row) }}</q-badge>
            </div>
          </q-card-section>
          <q-card-section class="q-pt-xs">
            <div v-for="f in current.fields" :key="f.key" class="q-mb-xs">
              <template v-if="row[f.key]">
                <span class="text-caption text-primary">{{ f.label }}: </span>
                <span class="text-body2 prewrap">{{ row[f.key] }}</span>
              </template>
            </div>
          </q-card-section>
        </q-card>
      </div>
      <div v-if="!rows.length" class="col-12 text-center text-dim q-pa-xl">ไม่พบข้อมูล</div>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import { tierNumber, rankNumber, skillKind, MONSTER_RANKS } from '@/game/rules.js'

const data = useDataStore()
const tab = ref('races')
const search = ref('')
const skillSource = ref(null)

const KIND_COLOR = { combat: 'deep-orange-8', support: 'teal-8', passive: 'blue-grey-7', ultimate: 'purple-8' }

const tabs = [
  { key: 'races', label: 'เผ่าพันธุ์', icon: 'groups', fields: [
    { key: 'traits', label: 'จุดเด่น' }, { key: 'subraces', label: 'เผ่าย่อย' },
    { key: 'weaknesses', label: 'จุดอ่อน' }, { key: 'lore', label: 'บทบาทในโลก' }] },
  { key: 'powerSources', label: 'สายพลัง', icon: 'bolt', fields: [
    { key: 'races', label: 'เหมาะกับ' }, { key: 'strengths', label: 'จุดเด่น/แพ้ทาง' }] },
  { key: 'skills', label: 'สกิล', icon: 'auto_fix_high',
    badge: r => `T${tierNumber(r.tier)} · ${r.category.split('/')[0].trim()}`,
    badgeColor: r => KIND_COLOR[skillKind(r.category)],
    fields: [{ key: 'source', label: 'สาย' }, { key: 'requirement', label: 'เงื่อนไข' },
      { key: 'effect', label: 'ผล' }, { key: 'cost', label: 'ราคา' }] },
  { key: 'monsters', label: 'มอนสเตอร์', icon: 'pest_control',
    badge: r => { const k = rankNumber(r.rank); const m = MONSTER_RANKS[k]; return `Rank ${k} · HP ${m.hp} · AC ${m.ac}` },
    badgeColor: r => ['', 'green-8', 'amber-8', 'orange-9', 'red-9', 'purple-9'][rankNumber(r.rank)],
    fields: [{ key: 'category', label: 'ประเภท' }, { key: 'rank', label: 'ระดับ' }, { key: 'intelligence', label: 'สติปัญญา' },
      { key: 'habitat', label: 'ถิ่นที่อยู่' }, { key: 'abilities', label: 'ความสามารถ/จุดอ่อน' }, { key: 'drops', label: 'ของดรอป' }] },
  { key: 'characters', label: 'ตัวละคร', icon: 'person_search', badge: r => r.origin,
    fields: [{ key: 'role', label: 'บทบาท' }, { key: 'raceInfo', label: 'เผ่า/อายุ/เพศ' }, { key: 'visual', label: 'รูปลักษณ์' },
      { key: 'trait', label: 'นิสัย' }, { key: 'abilities', label: 'พลัง/อาวุธ' }, { key: 'shortGoal', label: 'เป้าหมาย' }] },
  { key: 'factions', label: 'องค์กร', icon: 'flag', badge: r => r.alignment,
    fields: [{ key: 'goals', label: 'เป้าหมาย' }, { key: 'leader', label: 'ผู้นำ' }, { key: 'races', label: 'เผ่าหลัก' }, { key: 'dark', label: 'ด้านมืด' }] },
  { key: 'islands', label: 'ดินแดน', icon: 'public',
    fields: [{ key: 'theme', label: 'สภาพแวดล้อม' }, { key: 'power', label: 'ระบบพลัง' }, { key: 'factions', label: 'ขั้วอำนาจ' }, { key: 'conflict', label: 'ความขัดแย้ง' }] }
]

const current = computed(() => tabs.find(t => t.key === tab.value))

const rows = computed(() => {
  let list = data[tab.value]
  if (tab.value === 'skills' && skillSource.value) list = list.filter(s => s.source === skillSource.value)
  const q = (search.value ?? '').trim().toLowerCase()
  if (!q) return list
  return list.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(q)))
})
</script>

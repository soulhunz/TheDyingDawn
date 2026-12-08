<template>
  <q-page class="codex-page dawn-library-page" :style-fn="pageSize">
    <nav class="codex-navigation" aria-label="นำทาง">
      <q-btn flat no-caps icon="arrow_back" label="กลับ" @click="goBack" />
    </nav>
    <div class="codex-ledger dawn-panel">
    <header class="row items-center q-col-gutter-sm codex-heading">
      <div class="col-12 col-md">
        <h1 class="text-h5 font-title q-my-none">คลังข้อมูลโลก</h1>
        <div class="text-dim">ข้อมูลจาก Novel Master Bible — แก้ในชีตแล้วกด ⟳ เพื่ออัปเดต</div>
      </div>
      <div class="col-12 col-md-4">
        <q-input v-model="search" dense outlined dark clearable label="ค้นหาในหมวดนี้" debounce="150">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
    </header>

    <q-tabs v-model="tab" dense align="left" active-color="primary" indicator-color="primary" class="codex-tabs" outside-arrows mobile-arrows>
      <q-tab v-for="t in tabs" :key="t.key" :name="t.key" :label="`${t.label} (${data[t.key].length})`" :icon="t.icon" no-caps />
    </q-tabs>

    <div v-if="tab === 'skills'" class="codex-filter">
      <q-select
        v-model="skillSource" dense outlined dark emit-value map-options label="กรองตามสายพลัง"
        :display-value="skillSource ? undefined : 'ทุกสาย'"
        :options="[{ label: 'ทุกสาย', value: null }, ...data.powerSources.map(p => ({ label: splitName(p.name).th, value: p.id }))]"
      />
    </div>

    <div ref="tableViewport" class="codex-table-viewport" tabindex="0" role="region" :aria-label="current.label">
    <table class="codex-table" :aria-label="current.label">
      <thead>
        <tr>
          <th scope="col">รหัส</th>
          <th scope="col">ชื่อ</th>
          <th scope="col" class="codex-preview">{{ summaryField.label }}</th>
          <th scope="col" class="text-right">รายละเอียด</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="row in rows" :key="row.id">
          <tr class="codex-entry">
            <td class="codex-id">{{ row.id }}</td>
            <th scope="row">
              <q-icon v-if="tableIcon(row.id)" :name="row.id" size="24px" class="q-mr-xs" />
              {{ splitName(row.name).th }}
              <div v-if="splitName(row.name).en" class="codex-english">{{ splitName(row.name).en }}</div>
              <q-badge v-if="current.badge?.(row)" :color="current.badgeColor?.(row) ?? 'brown-8'" class="q-mt-xs">{{ current.badge(row) }}</q-badge>
            </th>
            <td class="codex-preview"><span>{{ row[summaryField.key] || '—' }}</span></td>
            <td class="text-right">
              <q-btn flat dense no-caps :icon="expandedId === row.id ? 'expand_less' : 'expand_more'"
                :aria-label="`${expandedId === row.id ? 'ปิด' : 'อ่าน'}รายละเอียด ${splitName(row.name).th}`"
                :aria-expanded="expandedId === row.id" @click="expandedId = expandedId === row.id ? null : row.id"
              />
            </td>
          </tr>
          <tr v-if="expandedId === row.id" class="codex-detail">
            <td colspan="4">
              <dl>
                <div v-for="f in current.fields.filter(field => row[field.key])" :key="f.key">
                  <dt>{{ f.label }}</dt>
                  <dd class="prewrap">{{ row[f.key] }}</dd>
                </div>
              </dl>
            </td>
          </tr>
        </template>
        <tr v-if="!rows.length"><td colspan="4" class="text-center q-pa-lg">ไม่พบข้อมูล</td></tr>
      </tbody>
    </table>
    </div>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import { tableIcon } from '@/game/tableIcons.js'
import { tierNumber, rankNumber, skillKind, MONSTER_RANKS } from '@/game/rules.js'

const router = useRouter()
const data = useDataStore()
const tableViewport = ref(null)
const pageSize = offset => ({ height: `calc(100dvh - ${offset}px)`, minHeight: 0 })

function goBack() {
  const { openedFromApp, back } = router.options.history.state
  if (openedFromApp && back) {
    router.back()
  } else {
    router.replace({ name: 'home' })
  }
}
const tab = ref('races')
const search = ref('')
const skillSource = ref(null)
const expandedId = ref(null)
watch([tab, search, skillSource], () => {
  expandedId.value = null
  if (tableViewport.value) tableViewport.value.scrollTop = 0
})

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
const summaryField = computed(() => current.value.key === 'skills'
  ? current.value.fields.find(f => f.key === 'effect')
  : current.value.fields[0])

const rows = computed(() => {
  let list = data[tab.value]
  if (tab.value === 'skills' && skillSource.value) list = list.filter(s => s.source === skillSource.value)
  const q = (search.value ?? '').trim().toLowerCase()
  if (!q) return list
  return list.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(q)))
})
</script>

<style scoped>
.codex-page { display: flex; flex-direction: column; gap: 12px; overflow: hidden; }
.codex-navigation { flex: none; }
.codex-ledger { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.codex-heading, .codex-tabs, .codex-filter { flex: none; }
.codex-heading, .codex-tabs, .codex-filter { padding: 12px 16px; border-bottom: 1px solid var(--dawn-line); }
.codex-heading { margin: 0; }
.codex-heading h1 { color: var(--dawn-brass); }
.codex-filter { max-width: 100%; }
.codex-filter .q-select { width: min(100%, 300px); }
.codex-table-viewport { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.codex-table-viewport:focus-visible { outline: 2px solid var(--dawn-gold); outline-offset: -2px; }
.codex-table { width: 100%; border-collapse: collapse; background: var(--dawn-paper); color: var(--dawn-paper-ink); }
.codex-table th, .codex-table td { padding: 10px 14px; text-align: start; border-bottom: 1px solid #ad85554d; }
.codex-table .text-right { text-align: right; }
.codex-table thead th { position: sticky; top: 0; z-index: 1; background: #c5a478; }
.codex-entry:hover, .codex-entry:focus-within { background: #f8e9c7; }
.codex-id { font-family: monospace; color: #684324; }
.codex-english { color: #654d38; font-size: .82rem; font-weight: 400; }
.codex-preview { width: 52%; }
.codex-preview span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.codex-detail { background: #f6e5be; }
.codex-detail dl { margin: 2px 0; display: grid; gap: 9px; }
.codex-detail dt { font-weight: 700; color: #704524; }
.codex-detail dd { margin: 0; overflow-wrap: anywhere; }
@media (max-width: 600px) {
  .codex-preview { display: none; }
  .codex-table th, .codex-table td { padding: 8px; }
}
</style>

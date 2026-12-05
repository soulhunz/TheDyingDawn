<template>
  <div class="row items-center no-wrap q-gutter-x-xs">
    <q-chip dense square :color="color" text-color="white" :icon="icon" class="q-ma-none">
      {{ label }}
      <q-tooltip>
        ข้อมูลโลกจาก Google Sheet<br>
        อัปเดตล่าสุด: {{ when }}<br>
        <span v-if="data.error" class="text-negative">{{ data.error }}</span>
      </q-tooltip>
    </q-chip>
    <q-btn flat round dense icon="sync" :loading="data.loading" @click="refresh">
      <q-tooltip>ดึงข้อมูลล่าสุดจากชีต</q-tooltip>
    </q-btn>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useQuasar } from 'quasar'
import { useDataStore } from '@/stores/data.js'

const $q = useQuasar()
const data = useDataStore()

const label = computed(() => ({ live: 'ชีตล่าสุด', cache: 'ข้อมูลแคช', snapshot: 'ข้อมูลออฟไลน์' })[data.source])
const color = computed(() => (data.error ? 'negative' : data.source === 'live' ? 'positive' : 'grey-8'))
const icon = computed(() => (data.source === 'live' ? 'cloud_done' : 'cloud_off'))
const when = computed(() => new Date(data.fetchedAt).toLocaleString('th-TH'))

async function refresh () {
  const ok = await data.refresh()
  $q.notify(ok
    ? { type: 'positive', message: `โหลดข้อมูลชีตแล้ว: ${data.races.length} เผ่า, ${data.skills.length} สกิล, ${data.monsters.length} มอนสเตอร์` }
    : { type: 'negative', message: `โหลดชีตไม่สำเร็จ: ${data.error} (ใช้ข้อมูลเดิมต่อ)` })
}
</script>

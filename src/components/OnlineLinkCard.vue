<template>
  <template v-if="session.canHost && session.hosting">
    <slot name="room-actions" :open-link="start" :link-active="t.status === 'on'" :link-starting="t.status === 'starting'" />
    <div class="online-box q-pa-sm">
      <div class="row items-center q-mb-xs">
        <q-icon name="public" color="info" size="20px" class="q-mr-xs" />
        <div class="text-subtitle2">เล่นผ่านอินเทอร์เน็ต (ไม่ต้องลง VPN)</div>
      </div>

      <template v-if="t.status === 'on'">
        <div class="text-caption text-dim">ส่งรหัสห้องนี้ให้เพื่อน แล้วให้เพื่อนวางในช่อง "ที่อยู่ห้อง"</div>
        <div class="code-box q-my-xs cursor-pointer" @click="copy(t.code, 'รหัสห้อง')">
          <span class="text-weight-bold">{{ t.code }}</span>
          <q-icon name="content_copy" class="q-ml-sm" size="16px" />
          <q-tooltip>คัดลอกรหัสห้อง</q-tooltip>
        </div>
        <div class="row q-gutter-xs">
          <q-btn dense flat no-caps size="sm" icon="link" label="คัดลอกลิงก์เต็ม" @click="copy(t.url, 'ลิงก์')" />
          <q-space />
          <q-btn dense flat no-caps size="sm" color="negative" icon="link_off" label="ปิดลิงก์" @click="session.stopTunnel()" />
        </div>
        <div v-if="!session.hostLocked" class="text-caption text-warning q-mt-xs">
          <q-icon name="warning" /> ห้องนี้ไม่มีรหัสผ่าน ใครได้รหัสห้องก็เข้าได้ — ตั้งรหัสผ่านตอนเปิดห้องเพื่อความปลอดภัย
        </div>
      </template>

      <template v-else-if="t.status === 'starting'">
        <div class="text-caption q-mb-xs">{{ stageLabel }}</div>
        <q-linear-progress :value="t.stage === 'download' ? t.percent / 100 : undefined" :indeterminate="t.stage !== 'download'" color="info" rounded />
      </template>

      <template v-else>
        <div class="text-caption text-dim q-mb-xs">
          สร้างลิงก์สาธารณะชั่วคราวผ่าน Cloudflare ให้เพื่อนเข้าได้จากทุกที่ ไม่ต้องตั้งค่าเราเตอร์
          (ครั้งแรกจะดาวน์โหลดตัวเชื่อมต่อ ~55 MB)
        </div>
        <q-banner v-if="t.error" dense rounded class="bg-negative text-white q-mb-xs">{{ t.error }}</q-banner>
        <q-btn v-if="!$slots['room-actions']" unelevated color="info" icon="wifi_tethering" label="เปิดลิงก์ออนไลน์" no-caps class="full-width" @click="start" />
      </template>
    </div>
  </template>
</template>

<script setup>
import { computed } from 'vue'
import { useQuasar, copyToClipboard } from 'quasar'
import { useSessionStore } from '@/stores/session.js'

const $q = useQuasar()
const session = useSessionStore()
const t = computed(() => session.tunnel)

const stageLabel = computed(() => ({
  prepare: 'กำลังเตรียม...',
  download: `กำลังดาวน์โหลดตัวเชื่อมต่อ ${t.value.percent}%`,
  install: 'กำลังตรวจสอบไฟล์...',
  connect: 'กำลังสร้างลิงก์ออนไลน์...'
})[t.value.stage] ?? 'กำลังเชื่อมต่อ...')

async function start () {
  try {
    await session.startTunnel()
    $q.notify({ type: 'positive', message: 'เปิดลิงก์ออนไลน์แล้ว ส่งรหัสห้องให้เพื่อนได้เลย' })
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  }
}

function copy (text, what) {
  copyToClipboard(text).then(() => $q.notify({ type: 'positive', message: `คัดลอก${what}แล้ว` }))
}
</script>

<style scoped>
.online-box { border: 1px solid rgba(74, 163, 199, 0.4); border-radius: 8px; background: rgba(74, 163, 199, 0.06); }
.code-box {
  font-family: Consolas, 'Courier New', monospace;
  font-size: 1.05rem;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.35);
  word-break: break-all;
  color: #8fd3f0;
}
</style>

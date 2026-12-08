<template>
  <q-page class="q-pa-lg">
    <div class="text-center q-mb-xl q-mt-md">
      <div class="font-title dawn-title-glow" style="font-size: clamp(2.2rem, 5vw, 3.6rem)">The Dying Dawn</div>
      <div class="text-subtitle1 text-dim">วันดับรุ่งอรุณ — เกมโต๊ะผจญภัยหลายผู้เล่นในหมู่เกาะแห่งม่านหมอก</div>
      <div class="dawn-divider q-mt-md" style="max-width: 520px; margin-inline: auto" />
    </div>

    <div class="row justify-center q-mb-lg">
      <q-input
        v-model="session.profile.name" outlined dense dark maxlength="30" label="ชื่อของคุณ (ผู้เล่น)"
        style="width: 320px" @update:model-value="session.saveProfile()"
      >
        <template #prepend><q-icon name="person" /></template>
      </q-input>
    </div>

    <div class="row q-col-gutter-lg justify-center">
      <!-- HOST -->
      <div class="col-12 col-md-5">
        <q-card class="dawn-panel full-height">
          <q-card-section>
            <div class="row items-center q-gutter-sm">
              <q-icon name="castle" size="32px" color="primary" />
              <div class="text-h6">เปิดห้อง (เป็น GM)</div>
            </div>
            <div class="text-dim q-mt-xs">เครื่องนี้จะเป็นเซิร์ฟเวอร์ ให้เพื่อนเชื่อมต่อด้วย IP ของคุณ</div>
          </q-card-section>

          <q-card-section v-if="session.canHost" class="q-gutter-md">
            <q-input v-model="roomName" outlined dense dark label="ชื่อห้อง / ชื่อแคมเปญ" maxlength="60" />
            <div class="row q-col-gutter-sm">
              <q-input v-model.number="port" class="col-5" outlined dense dark type="number" label="พอร์ต" hint="ค่าเริ่มต้น 3999" :disable="session.hosting" />
              <q-input
                v-model="hostPassword" class="col-7" outlined dense dark :type="showPw ? 'text' : 'password'" maxlength="64"
                label="รหัสผ่านห้อง (ไม่บังคับ)" hint="แนะนำเมื่อเปิดลิงก์ออนไลน์" :disable="session.hosting"
              >
                <template #append><q-icon :name="showPw ? 'visibility_off' : 'visibility'" class="cursor-pointer" @click="showPw = !showPw" /></template>
              </q-input>
            </div>
            <div v-if="!session.hosting && saveInfo" class="save-box q-pa-sm">
              <template v-if="saveInfo.corrupt">
                <div class="text-warning"><q-icon name="warning" /> เซฟอัตโนมัติเดิมเปิดไม่ได้ — จะเก็บไว้เป็นไฟล์สำรองและเริ่มเกมใหม่</div>
              </template>
              <template v-else>
                <div class="row items-center q-mb-xs">
                  <q-icon name="save" color="positive" size="20px" class="q-mr-xs" />
                  <div class="text-subtitle2">พบเกมที่บันทึกไว้</div>
                </div>
                <div class="text-caption">
                  <b>{{ saveInfo.name }}</b>{{ saveInfo.scene ? ` · ${saveInfo.scene}` : '' }}<br>
                  {{ saveInfo.characters }} ตัวละคร · {{ saveInfo.tokens }} โทเคน
                  <span v-if="saveInfo.inCombat"> · กำลังต่อสู้ รอบ {{ saveInfo.round }}</span><br>
                  <span v-if="saveInfo.players.length">ผู้เล่น: {{ saveInfo.players.join(', ') }}<br></span>
                  <span class="text-dim">บันทึกล่าสุด {{ new Date(saveInfo.savedAt).toLocaleString('th-TH') }}</span>
                </div>
                <q-option-group
                  v-model="resume" dense inline class="q-mt-xs"
                  :options="[{ label: 'เล่นต่อจากเซฟนี้', value: true }, { label: 'เริ่มเกมใหม่ (เก็บเซฟเก่าเป็นสำรอง)', value: false }]"
                />
              </template>
            </div>
            <q-btn
              v-if="!session.hosting" unelevated color="primary" icon="play_arrow"
              :label="saveInfo && !saveInfo.corrupt && resume ? 'เล่นต่อและเข้าเป็น GM' : 'เปิดห้องและเข้าเป็น GM'"
              class="full-width" :loading="busy === 'host'" @click="host"
            />
            <div v-else class="q-gutter-sm">
              <q-banner dense rounded class="bg-positive text-white">
                ห้องเปิดอยู่ที่พอร์ต {{ session.profile.port }} — ส่งที่อยู่ด้านล่างให้เพื่อน
                <div class="text-caption"><q-icon name="save" /> บันทึกอัตโนมัติทุกการกระทำ ปิดแอปแล้วเปิดใหม่เล่นต่อได้</div>
              </q-banner>
              <q-btn unelevated color="primary" icon="casino" label="ไปที่โต๊ะ" to="/table" class="full-width" />
              <q-btn flat color="negative" icon="stop" label="ปิดห้อง" class="full-width" @click="stopHost" />
            </div>
            <OnlineLinkCard />
            <q-list v-if="addresses.length" dense bordered class="rounded-borders">
              <q-item-label header>ที่อยู่ในวง LAN / VPN</q-item-label>
              <q-item v-for="a in addresses" :key="a.address" clickable @click="copy(`${a.address}:${session.profile.port}`)">
                <q-item-section>
                  <q-item-label class="text-weight-bold">{{ a.address }}:{{ session.profile.port }}</q-item-label>
                  <q-item-label caption>{{ a.name }}</q-item-label>
                </q-item-section>
                <q-item-section side><q-icon name="content_copy" /></q-item-section>
              </q-item>
            </q-list>
            <div class="text-caption text-dim">
              เพื่อนบ้านเดียวกันใช้ที่อยู่ LAN ได้เลย · เพื่อนต่างบ้านใช้ "ลิงก์ออนไลน์" ด้านบน
              (หรือ IP ของ Hamachi / ZeroTier / Radmin VPN ถ้าทุกคนลงไว้แล้ว) · ครั้งแรก Windows จะถามสิทธิ์ไฟร์วอลล์ ให้กด "อนุญาต"
            </div>
          </q-card-section>

          <q-card-section v-else>
            <q-banner rounded class="bg-dark">
              <template #avatar><q-icon name="info" color="info" /></template>
              กำลังเปิดในเบราว์เซอร์ — การเปิดห้องในแอปใช้ได้กับเวอร์ชัน Electron
              (<code>npm run dev:electron</code>) หรือรันเซิร์ฟเวอร์แยกด้วย <code>npm run server</code>
              แล้วเข้าร่วมที่ <code>localhost:3999</code>
            </q-banner>
            <q-btn
              unelevated color="primary" icon="login" label="เข้า localhost:3999 เป็น GM" class="full-width q-mt-md"
              :loading="busy === 'local'" @click="join('localhost:3999', true, 'local')"
            />
          </q-card-section>
        </q-card>
      </div>

      <!-- JOIN -->
      <div class="col-12 col-md-5">
        <q-card class="dawn-panel full-height">
          <q-card-section>
            <div class="row items-center q-gutter-sm">
              <q-icon name="sailing" size="32px" color="secondary" />
              <div class="text-h6">เข้าร่วมห้องเพื่อน</div>
            </div>
            <div class="text-dim q-mt-xs">วาง "รหัสห้อง" ออนไลน์ หรือ IP:พอร์ต ที่ GM ส่งให้</div>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input
              v-model="joinUrl" outlined dense dark label="ที่อยู่ห้อง / รหัสห้อง" placeholder="เช่น brave-river-sky-moon หรือ 192.168.1.20:3999"
              :hint="joinHint" @keyup.enter="join(joinUrl, wantGm, 'join')"
            >
              <template #prepend><q-icon :name="isOnlineCode ? 'public' : 'lan'" /></template>
            </q-input>
            <q-input
              v-model="joinPassword" outlined dense dark type="password" label="รหัสผ่านห้อง (ถ้ามี)" maxlength="64"
              @keyup.enter="join(joinUrl, wantGm, 'join')"
            >
              <template #prepend><q-icon name="lock" /></template>
            </q-input>
            <q-toggle v-model="wantGm" label="ขอเป็น GM (ได้เมื่อห้องยังไม่มี GM · ห้องที่มี GM แล้วต้องให้ GM มอบสิทธิ์)" />
            <q-btn
              unelevated color="secondary" icon="login" label="เข้าร่วม" class="full-width"
              :loading="busy === 'join'" @click="join(joinUrl, wantGm, 'join')"
            />
            <q-banner v-if="session.error" dense rounded class="bg-negative text-white">{{ session.error }}</q-banner>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <div class="row justify-center q-mt-xl">
      <div class="col-12 col-md-10">
        <q-card flat class="dawn-panel">
          <q-card-section class="row items-center q-col-gutter-md">
            <div class="col-12 col-sm">
              <div class="text-subtitle1">โลกของเกม</div>
              <div class="text-dim">
                {{ data.islands.length }} ดินแดน · {{ data.races.length }} เผ่าพันธุ์ · {{ data.powerSources.length }} สายพลัง ·
                {{ data.skills.length }} สกิล · {{ data.monsters.length }} มอนสเตอร์ · {{ data.characters.length }} ตัวละครจากนิยาย ·
                {{ data.factions.length }} องค์กร
              </div>
            </div>
            <div class="col-auto">
              <q-btn outline color="primary" icon="menu_book" label="เปิดคลังข้อมูล" to="/codex" />
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar, copyToClipboard } from 'quasar'
import { useSessionStore } from '@/stores/session.js'
import { useDataStore } from '@/stores/data.js'
import { tunnelCodeToUrl } from '@/game/net.js'
import OnlineLinkCard from '@/components/OnlineLinkCard.vue'

const $q = useQuasar()
const router = useRouter()
const session = useSessionStore()
const data = useDataStore()

const roomName = ref('โต๊ะแห่งรุ่งอรุณ')
const port = ref(session.profile.port || 3999)
const joinUrl = ref(session.profile.lastUrl?.replace(/^https?:\/\//, '') ?? '')
const wantGm = ref(false)
const busy = ref(null)
const hostPassword = ref('')
const joinPassword = ref('')
const showPw = ref(false)
const saveInfo = ref(null)
const resume = ref(true)

const isOnlineCode = computed(() => Boolean(tunnelCodeToUrl(joinUrl.value)))
const joinHint = computed(() => (isOnlineCode.value ? 'เชื่อมต่อผ่านอินเทอร์เน็ต (ลิงก์ออนไลน์)' : ''))

const addresses = computed(() => (session.hosting ? session.hostAddresses : []))

onMounted(async () => {
  await session.refreshHostStatus()
  if (!session.hosting) saveInfo.value = await session.loadSaveInfo()
})

function needName () {
  if (session.profile.name.trim()) return false
  $q.notify({ type: 'warning', message: 'ตั้งชื่อผู้เล่นก่อน' })
  return true
}

async function host () {
  if (needName()) return
  busy.value = 'host'
  try {
    const res = await session.host({
      port: port.value,
      roomName: roomName.value,
      password: hostPassword.value,
      resume: resume.value
    })
    if (res.resumed) $q.notify({ type: 'positive', icon: 'save', message: 'เล่นต่อจากเซฟล่าสุดแล้ว' })
    if (res.warning) $q.notify({ type: 'warning', message: res.warning, timeout: 6000 })
    router.push('/table')
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  } finally {
    busy.value = null
  }
}

async function stopHost () {
  await session.stopHosting()
  saveInfo.value = await session.loadSaveInfo()
  resume.value = true
  $q.notify({ message: 'ปิดห้องแล้ว' })
}

async function join (url, gm, key) {
  if (needName()) return
  busy.value = key
  try {
    await session.connect(url, { wantGm: gm, password: key === 'join' ? joinPassword.value : '' })
    router.push('/table')
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  } finally {
    busy.value = null
  }
}

function copy (text) {
  copyToClipboard(text).then(() => $q.notify({ type: 'positive', message: `คัดลอก ${text} แล้ว` }))
}
</script>

<style scoped>
.save-box { border: 1px solid rgba(76, 175, 80, 0.4); border-radius: 8px; background: rgba(76, 175, 80, 0.06); }
</style>

<template>
  <q-page class="lobby" :style-fn="lobbySize">
    <div class="lobby-content">
      <header class="lobby-hero">
        <h1 class="font-title">{{ session.playerTest ? 'ทดสอบโหมดผู้เล่น' : 'The Dying Dawn' }}</h1>
        <p>{{ session.playerTest ? 'เข้าห้องด้วยตัวตนทดสอบ ให้หน้าต่าง GM เปิดอยู่ระหว่างเล่น' : 'เกมโต๊ะผจญภัยหลายผู้เล่นในหมู่เกาะแห่งม่านหมอก' }}</p>
      </header>

      <section class="lobby-profile" aria-labelledby="profile-title">
        <h2 id="profile-title">ตั้งชื่อก่อนเข้าเล่น</h2>
        <q-input
          ref="playerNameInput" v-model="session.profile.name" outlined dense dark maxlength="30" label="ชื่อผู้เล่น"
          @update:model-value="session.saveProfile()"
        >
          <template #prepend><q-icon name="person" /></template>
        </q-input>
      </section>

      <div class="room-grid" :class="{ 'room-grid-player': session.playerTest }">
        <q-btn v-if="!session.playerTest" flat no-caps align="left" class="room-card room-choice" @click="chooseMode('host')">
          <span class="room-icon"><q-icon name="castle" size="26px" /></span>
          <span class="room-choice-copy">
            <strong>{{ session.hosting ? 'จัดการห้อง GM' : 'เปิดห้องเป็น GM' }}</strong>
            <span>{{ saveInfo && !saveInfo.corrupt && !session.hosting ? 'เล่นต่อจากเซฟหรือเริ่มแคมเปญใหม่' : 'สร้างโต๊ะและชวนเพื่อนมาเล่น' }}</span>
          </span>
          <q-icon name="chevron_right" class="room-choice-arrow" />
        </q-btn>
        <q-btn flat no-caps align="left" class="room-card room-card-join room-choice" @click="chooseMode('join')">
          <span class="room-icon"><q-icon name="sailing" size="26px" /></span>
          <span class="room-choice-copy">
            <strong>{{ session.playerTest ? 'เข้าห้องเป็นผู้เล่นทดสอบ' : 'เข้าร่วมห้องเพื่อน' }}</strong>
            <span>ใช้รหัสห้องหรือที่อยู่ที่ GM ส่งให้</span>
          </span>
          <q-icon name="chevron_right" class="room-choice-arrow" />
        </q-btn>
      </div>
    </div>

    <q-btn unelevated no-caps icon="person_search" label="ดูข้อมูลตัวละคร"
      class="room-card character-menu" to="/characters" />

    <q-dialog v-model="modeOpen" :persistent="Boolean(busy)" aria-labelledby="room-mode-title">
        <q-card v-if="mode === 'host'" flat class="room-card room-dialog">
          <q-card-section class="room-card-heading">
            <div class="room-icon"><q-icon name="castle" size="24px" /></div>
            <div>
              <h2 id="room-mode-title">เปิดห้องเป็น GM</h2>
              <p>สร้างแคมเปญหรือเล่นต่อจากเซฟ แล้วชวนเพื่อนเข้าห้อง</p>
            </div>
            <q-space />
            <q-btn v-close-popup flat round dense icon="close" aria-label="กลับไปเลือกโหมด" :disable="Boolean(busy)" />
          </q-card-section>

          <q-card-section v-if="session.canHost" class="room-fields">
            <template v-if="!session.hosting">
              <q-input v-model="roomName" outlined dense dark label="ชื่อห้อง / ชื่อแคมเปญ" maxlength="60" />
                <q-input
                  v-model="hostPassword" outlined dense dark :type="showPw ? 'text' : 'password'" maxlength="64"
                  label="รหัสผ่านห้อง (ไม่บังคับ)" :disable="session.hosting"
                >
                  <template #append>
                    <q-btn flat round dense :icon="showPw ? 'visibility_off' : 'visibility'" :aria-label="showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'" @click="showPw = !showPw" />
                  </template>
                </q-input>
              <q-expansion-item dense icon="tune" label="ตั้งค่าเครือข่าย" class="room-options">
                <q-input v-model.number="port" outlined dense dark type="number" label="พอร์ต" hint="ค่าเริ่มต้น 3999" :disable="session.hosting" />
              </q-expansion-item>
              <div v-if="saveInfo" class="save-box q-pa-sm">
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
                    :options="resumeOptions"
                  />
                </template>
              </div>
              <q-btn
                unelevated color="primary" icon="play_arrow"
                :label="saveInfo && !saveInfo.corrupt && resume ? 'เล่นต่อและเข้าเป็น GM' : 'เปิดห้องและเข้าเป็น GM'"
                no-caps class="room-action full-width" :loading="busy === 'host'" @click="host"
              />
            </template>
            <section v-else class="host-session" aria-labelledby="host-session-title">
              <header class="host-session-heading">
                <div>
                  <h3 id="host-session-title">ห้องปัจจุบัน</h3>
                  <div class="text-caption text-dim"><q-icon name="save" /> บันทึกอัตโนมัติ</div>
                </div>
                <q-badge outline color="positive" :label="`เปิดอยู่ · พอร์ต ${session.profile.port}`" />
              </header>
              <OnlineLinkCard>
                <template #room-actions="{ openLink, linkActive, linkStarting }">
                  <div class="host-session-actions" role="group" aria-label="จัดการห้องปัจจุบัน">
                    <q-btn unelevated no-caps color="primary" text-color="black" icon="casino" label="ไปที่โต๊ะ" to="/table" />
                    <q-btn outline no-caps color="negative" icon="stop" label="ปิดห้อง" :loading="busy === 'stop'" @click="confirmStopHost" />
                    <q-btn outline no-caps class="host-online-action" color="info" :icon="linkActive ? 'check' : 'wifi_tethering'"
                      :label="linkActive ? 'เปิดลิงก์แล้ว' : 'เปิดลิงก์ออนไลน์'"
                      :disable="linkActive" :loading="linkStarting" @click="openLink"
                    />
                  </div>
                </template>
              </OnlineLinkCard>
            </section>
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
            <p v-if="session.hosting" class="room-help">
              เล่นผ่านเครือข่ายเดียวกันให้แชร์ที่อยู่ LAN เล่นต่างเครือข่ายให้เปิดลิงก์ออนไลน์
            </p>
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
        <q-card v-else flat class="room-card room-card-join room-dialog">
          <q-card-section class="room-card-heading">
            <div class="room-icon"><q-icon name="sailing" size="24px" /></div>
            <div>
              <h2 id="room-mode-title">{{ session.playerTest ? 'เข้าห้องเป็นผู้เล่นทดสอบ' : 'เข้าร่วมห้องเพื่อน' }}</h2>
              <p>ใช้รหัสห้องหรือที่อยู่ที่ GM ส่งให้</p>
            </div>
            <q-space />
            <q-btn v-close-popup flat round dense icon="close" aria-label="กลับไปเลือกโหมด" :disable="Boolean(busy)" />
          </q-card-section>
          <q-card-section class="room-fields">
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
            <q-expansion-item v-if="!session.playerTest" dense icon="tune" label="ตัวเลือกการเข้าร่วม" class="room-options">
              <q-toggle v-model="wantGm" checked-icon="workspace_premium" unchecked-icon="person" label="ขอเป็น GM" />
              <div class="text-caption text-dim q-px-sm q-pb-sm">ใช้ได้เมื่อห้องยังไม่มี GM หากมี GM แล้ว ให้ GM มอบสิทธิ์ในห้อง</div>
            </q-expansion-item>
            <q-btn
              unelevated color="secondary" icon="login" label="เข้าร่วมห้อง" no-caps class="room-action full-width"
              :loading="busy === 'join'" @click="join(joinUrl, wantGm, 'join')"
            />
            <q-banner v-if="session.error" dense rounded class="bg-negative text-white">{{ session.error }}</q-banner>
          </q-card-section>
        </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar, copyToClipboard } from 'quasar'
import { useSessionStore } from '@/stores/session.js'
import { tunnelCodeToUrl } from '@/game/net.js'
import OnlineLinkCard from '@/components/OnlineLinkCard.vue'

const $q = useQuasar()
const router = useRouter()
const session = useSessionStore()
const playerNameInput = ref(null)
const mode = ref('join')
const modeOpen = ref(session.playerTest && Boolean(session.profile.name.trim()))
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
const resumeOptions = [
  { label: 'เล่นต่อจากเซฟนี้', value: true },
  { label: 'เริ่มเกมใหม่ (เก็บเซฟเก่าเป็นสำรอง)', value: false }
].map(option => ({ ...option, checkedIcon: 'circle', uncheckedIcon: 'radio_button_unchecked' }))

const lobbySize = (offset, height) => ({
  height: height ? `${Math.max(0, height - offset)}px` : `calc(100dvh - ${offset}px)`,
  minHeight: 0
})

function chooseMode (choice) {
  if (needName()) return
  mode.value = choice
  modeOpen.value = true
}

const isOnlineCode = computed(() => Boolean(tunnelCodeToUrl(joinUrl.value)))
const joinHint = computed(() => (isOnlineCode.value ? 'เชื่อมต่อผ่านอินเทอร์เน็ต (ลิงก์ออนไลน์)' : ''))

const addresses = computed(() => (session.hosting ? session.hostAddresses : []))

onMounted(async () => {
  await session.refreshHostStatus()
  if (!session.hosting) saveInfo.value = await session.loadSaveInfo()
})

function needName () {
  if (session.profile.name.trim()) return false
  playerNameInput.value?.focus()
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

function confirmStopHost () {
  $q.dialog({
    title: 'ปิดห้องปัจจุบัน?',
    message: 'ผู้เล่นทุกคนจะออกจากห้อง และลิงก์ออนไลน์ของห้องนี้จะถูกปิด',
    dark: true,
    cancel: { label: 'เล่นต่อ', flat: true, noCaps: true },
    ok: { label: 'ยืนยันปิดห้อง', color: 'negative', noCaps: true }
  }).onOk(stopHost)
}

async function stopHost () {
  busy.value = 'stop'
  try {
    await session.stopHosting()
    $q.notify({ type: 'positive', message: 'ปิดห้องแล้ว' })
    saveInfo.value = await session.loadSaveInfo()
    resume.value = true
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  } finally {
    busy.value = null
  }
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
.lobby {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background:
    linear-gradient(180deg, rgba(13, 16, 17, .1) 20%, rgba(16, 17, 18, .88) 100%),
    linear-gradient(90deg, rgba(11, 13, 16, .7), transparent 80%),
    #101112 url('../css/dawn-archipelago.png') center / cover no-repeat;
}
.lobby::before, .lobby::after {
  content: '';
  position: absolute;
  pointer-events: none;
}
.lobby::before {
  inset: 0;
  background: radial-gradient(ellipse at 74% 32%, #ff9d462e, transparent 32%);
  animation: dawn-light 12s ease-in-out infinite alternate;
}
.lobby::after {
  inset: 27% -22% 4%;
  background:
    radial-gradient(ellipse at 28% 56%, #a9c4ba2b, transparent 27%),
    radial-gradient(ellipse at 72% 40%, #88a9aa25, transparent 26%),
    radial-gradient(ellipse at 58% 77%, #bdc9b91f, transparent 29%);
  animation: dawn-fog 34s ease-in-out infinite alternate;
}
@keyframes dawn-light {
  from { opacity: .42; }
  to { opacity: 1; }
}
@keyframes dawn-fog {
  from { transform: translate3d(-9%, 0, 0); opacity: .48; }
  to { transform: translate3d(9%, -4%, 0); opacity: .92; }
}
.lobby-content {
  position: relative;
  z-index: 1;
  max-width: 1136px;
  margin-inline: auto;
  padding: clamp(12px, 4vh, 40px) clamp(16px, 4vw, 40px);
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.lobby-hero {
  display: grid;
  align-content: end;
  padding-block: 0 clamp(10px, 4vh, 36px);
}
.lobby-hero h1 {
  margin: 0;
  color: #ffe0aa;
  font-size: clamp(2.35rem, 6vw, 4.8rem);
  line-height: 1.04;
  text-shadow: 0 3px 22px #0a0807, 0 1px 1px #0a0807;
}
.lobby-hero p {
  margin: 12px 0 0;
  color: #f7e9d5;
  font-size: clamp(.95rem, 1.8vw, 1.14rem);
  text-shadow: 0 1px 8px #060606, 0 1px 3px #060606;
}
.lobby-profile, .room-card {
  border: 1px solid var(--dawn-frame);
  border-radius: 9px;
  background: var(--dawn-wood);
  box-shadow: inset 0 0 0 3px #180f0b, 0 6px 14px #0006;
}
.lobby-profile {
  display: grid;
  grid-template-columns: 1fr minmax(200px, 360px);
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 20px;
}
.lobby-profile h2, .room-card h2 {
  margin: 0;
  font-weight: 700;
  line-height: 1.35;
}
.lobby-profile h2 { font-size: 1rem; }
.room-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.room-grid-player { grid-template-columns: minmax(0, 560px); }
.room-card { --room-accent: #f0c586; --room-border: #a77649; border-color: var(--room-border); overflow: hidden; }
.room-card-join { --room-accent: #d0e5d9; --room-border: #6b8781; }
.room-choice { min-height: 88px; padding: 12px clamp(10px, 2vw, 20px); text-align: start; }
.room-choice :deep(.q-btn__content) { flex-wrap: nowrap; gap: 12px; }
.room-choice-copy { display: grid; flex: 1; min-width: 0; }
.room-choice-copy strong { color: var(--room-accent); font-size: clamp(1rem, 2vw, 1.22rem); }
.room-choice-copy span { color: #d0c3b5; font-size: .84rem; }
.room-choice-arrow { color: var(--room-accent); }
.character-menu {
  position: absolute;
  z-index: 2;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  min-height: 44px;
  border: 1px solid var(--room-border);
  border-radius: 8px;
  color: var(--room-accent);
  background: var(--dawn-wood);
  font-weight: 700;
}
.room-dialog { width: 550px; max-width: calc(100vw - 32px); overflow-y: auto; }
.room-card-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px 14px;
  border-bottom: 1px solid var(--room-border);
  background: linear-gradient(95deg, #d3a35b17, transparent 65%);
}
.room-icon {
  display: grid;
  place-items: center;
  flex: 0 0 44px;
  height: 44px;
  border: 1px solid var(--room-border);
  border-radius: 50%;
  color: var(--room-accent);
  background: #20150e;
  box-shadow: inset 0 0 0 3px #ffffff0d;
}
.room-card h2 { color: var(--room-accent); font-size: 1.2rem; }
.room-card-heading p, .room-help { margin: 3px 0 0; color: #d0c3b5; font-size: .86rem; }
.room-fields { display: grid; gap: 12px; padding: 16px 20px 20px; }
.lobby-profile :deep(.q-field__control), .room-fields :deep(.q-field__control) { background: #150e0acc; }
.room-options { border: 1px solid #ad856640; border-radius: 5px; color: #ecd3b0; background: #110b0766; }
.room-options :deep(.q-expansion-item__content) { padding: 4px 8px 0; }
.room-action { min-height: 42px; font-weight: 700; box-shadow: inset 0 0 0 1px #ffdfa957, 0 2px 0 #120d08; }
.host-session { display: grid; gap: 12px; padding: 12px; border: 1px solid var(--dawn-frame); border-radius: 8px; background: #1d140e; }
.host-session-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.host-session-heading h3 { margin: 0; color: var(--dawn-brass); font-size: 1rem; font-weight: 700; line-height: 1.4; }
.host-session-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.host-session-actions .q-btn { min-height: 42px; }
.host-online-action { grid-column: 1 / -1; }
.save-box { border: 1px solid rgba(76, 175, 80, 0.4); border-radius: 8px; background: rgba(76, 175, 80, 0.06); }
@media (max-width: 700px) {
  .room-grid { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .lobby-profile { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .lobby { background-position: center top, center top, 62% top; }
}
@media (max-height: 520px) {
  .lobby-hero h1 { font-size: clamp(1.7rem, 5vw, 2.6rem); }
  .lobby-hero p { margin-top: 4px; }
  .lobby-profile { margin-bottom: 8px; padding: 6px 10px; }
  .room-choice { min-height: 56px; padding-block: 4px; }
  .lobby-content { padding-bottom: 70px; }
}
@media (prefers-reduced-motion: reduce) {
  .lobby::before, .lobby::after { animation: none; opacity: .46; }
}
</style>

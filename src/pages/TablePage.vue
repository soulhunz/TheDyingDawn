<template>
  <q-layout view="hHh LpR fFf">
    <q-header bordered class="bg-dark" style="border-color: var(--dawn-line)">
      <q-toolbar>
        <q-btn flat dense round icon="menu" @click="leftOpen = !leftOpen" />
        <q-icon name="wb_twilight" color="primary" size="24px" class="q-ml-sm" />
        <div class="q-ml-sm column">
          <div class="font-title text-subtitle1 dawn-title-glow">{{ room?.name ?? 'The Dying Dawn' }}</div>
          <div v-if="room?.scene?.title" class="text-caption text-dim ellipsis" style="max-width: 40vw">
            📜 {{ room.scene.title }}<span v-if="island"> · {{ splitName(island.name).th }}</span>
          </div>
        </div>
        <q-space />
        <q-chip dense :color="statusColor" text-color="white" :icon="room?.isGm ? 'workspace_premium' : 'person'">
          {{ session.profile.name }}{{ room?.isGm ? ' (GM)' : '' }} · {{ statusLabel }}
        </q-chip>
        <q-chip dense outline color="grey-5" icon="group">{{ onlineCount }}</q-chip>
        <q-btn flat dense icon="help_outline" @click="guideOpen = true"><q-tooltip>วิธีเล่น</q-tooltip></q-btn>
        <q-btn flat dense icon="menu_book" to="/codex"><q-tooltip>คลังข้อมูล</q-tooltip></q-btn>
        <q-btn flat dense icon="logout" @click="leave"><q-tooltip>ออกจากโต๊ะ</q-tooltip></q-btn>
        <q-btn flat dense round icon="forum" @click="rightOpen = !rightOpen" />
      </q-toolbar>
    </q-header>

    <template v-if="room">
      <q-drawer v-model="leftOpen" side="left" bordered :width="340" class="bg-dark" style="border-color: var(--dawn-line)">
        <q-tabs v-model="leftTab" dense active-color="primary" indicator-color="primary" no-caps>
          <q-tab name="party" icon="groups" label="ปาร์ตี้" />
          <q-tab name="token" icon="ads_click" label="การกระทำ" />
          <q-tab v-if="room.isGm" name="gm" icon="workspace_premium" label="GM" />
        </q-tabs>
        <q-scroll-area class="fit" style="height: calc(100% - 50px)">
          <div class="q-pa-sm">
            <PartyPanel v-if="leftTab === 'party'" :room="room" :me="room.me" @edit="openEditor" @view="openSheet" @place="place" @remove="removeCharacter" />
            <TokenActions
              v-else-if="leftTab === 'token'"
              :token="selectedToken" :character="selectedCharacter" :tokens="session.tokensList" :target-id="targetId"
              :can-control="selectedToken ? canControl(selectedToken) : false" :is-gm="room.isGm"
              @act="act" @target="targetId = $event"
            />
            <GmPanel v-else-if="leftTab === 'gm' && room.isGm" :room="room" @act="act" @export="exportCampaign" @import="importCampaign" />
          </div>
        </q-scroll-area>
      </q-drawer>

      <q-drawer v-model="rightOpen" side="right" bordered :width="360" class="bg-dark" style="border-color: var(--dawn-line)">
        <GameLog :log="room.log" :me="room.me" @chat="t => act('chat', { text: t })" @roll="r => act('roll', r)" />
      </q-drawer>

      <q-page-container>
        <q-page class="column no-wrap" :style-fn="pageStyle">
          <CombatTracker :combat="room.combat" :tokens="room.tokens" :settings="room.settings" :is-gm="room.isGm" :me="room.me" @act="act" @select="selectToken" />
          <q-banner v-if="room.scene.text" dense class="scene-banner">
            <div class="prewrap text-body2">{{ room.scene.text }}</div>
          </q-banner>
          <div class="col relative-position" style="min-height: 0">
            <BattleMap
              :map="room.map" :tokens="session.tokensList" :selected-id="selectedId" :target-id="targetId"
              :current-id="room.combat.currentTokenId" :can-move="canControl" :fog="room.fog" :is-gm="room.isGm"
              :walls="room.walls ?? []" :vision="room.vision ?? ''" :lighting="room.settings.lighting ?? { enabled: false }"
              @select="selectToken" @target="setTarget" @move="p => act('token:move', p)" @clear="selectedId = null; targetId = null"
              @fog="f => act(f.reveal ? 'fog:reveal' : 'fog:hide', { cells: f.cells })"
              @wall="w => act('wall:add', w)" @wall-remove="id => act('wall:remove', { id })"
              @door="id => act('door:toggle', { id })"
              @door-lock="w => act('wall:update', { id: w.id, patch: { locked: !w.locked } })"
            />
            <DiceTray :log="room.log" @roll="r => act('roll', r)" />
          </div>
        </q-page>
      </q-page-container>
    </template>

    <q-page-container v-else>
      <q-page class="flex flex-center column q-gutter-md">
        <q-spinner-orbit v-if="session.status === 'connecting' || session.status === 'reconnecting'" size="48px" color="primary" />
        <div class="text-dim">{{ session.status === 'reconnecting' ? 'กำลังเชื่อมต่อใหม่...' : 'ยังไม่ได้เข้าห้อง' }}</div>
        <q-banner v-if="session.error" dense rounded class="bg-negative text-white">{{ session.error }}</q-banner>
        <q-btn unelevated color="primary" label="กลับหน้าแรก" to="/" />
      </q-page>
    </q-page-container>

    <HowToPlay v-model="guideOpen" :start-tab="guideSeen ? 'screen' : 'start'" />
  </q-layout>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar, exportFile } from 'quasar'
import { useSessionStore } from '@/stores/session.js'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import PartyPanel from '@/components/PartyPanel.vue'
import TokenActions from '@/components/TokenActions.vue'
import GmPanel from '@/components/GmPanel.vue'
import GameLog from '@/components/GameLog.vue'
import BattleMap from '@/components/BattleMap.vue'
import CombatTracker from '@/components/CombatTracker.vue'
import CharacterEditor from '@/components/CharacterEditor.vue'
import CharacterSheet from '@/components/CharacterSheet.vue'
import DiceTray from '@/components/DiceTray.vue'
import HowToPlay from '@/components/HowToPlay.vue'

const $q = useQuasar()
const router = useRouter()
const session = useSessionStore()
const data = useDataStore()

const leftOpen = ref(true)
const rightOpen = ref(true)
const leftTab = ref('party')
const selectedId = ref(null)
const targetId = ref(null)

const GUIDE_SEEN_KEY = 'dawn.guideSeen'
const guideSeen = ref(Boolean(localStorage.getItem(GUIDE_SEEN_KEY)))
const guideOpen = ref(!guideSeen.value)
watch(guideOpen, v => {
  if (v || guideSeen.value) return
  guideSeen.value = true
  localStorage.setItem(GUIDE_SEEN_KEY, '1')
})

const room = computed(() => session.room)
const island = computed(() => data.islandById[room.value?.scene?.islandId])
const onlineCount = computed(() => Object.values(room.value?.players ?? {}).filter(p => p.connected).length)
const selectedToken = computed(() => room.value?.tokens[selectedId.value] ?? null)
const selectedCharacter = computed(() => (selectedToken.value?.characterId ? room.value.characters[selectedToken.value.characterId] : null))
const statusColor = computed(() => ({ connected: 'positive', reconnecting: 'warning', connecting: 'info' })[session.status] ?? 'negative')
const statusLabel = computed(() => ({ connected: 'ออนไลน์', reconnecting: 'หลุด...', connecting: 'กำลังต่อ' })[session.status] ?? 'ออฟไลน์')

// tokens can disappear (removed / hidden): drop stale selections
watch(() => room.value?.tokens, tokens => {
  if (selectedId.value && !tokens?.[selectedId.value]) selectedId.value = null
  if (targetId.value && !tokens?.[targetId.value]) targetId.value = null
})

// when it becomes my turn, select my token automatically
watch(() => room.value?.combat?.currentTokenId, id => {
  const t = room.value?.tokens[id]
  if (t && t.ownerId === room.value.me) {
    selectedId.value = id
    leftTab.value = 'token'
    $q.notify({ message: `ถึงตาของ ${t.name}!`, color: 'primary', textColor: 'black', icon: 'campaign', timeout: 2000 })
  }
})

// fixed-height page so the map scrolls inside instead of the window
const pageStyle = (offset, height) => ({ height: `${height - offset}px` })

const canControl = t => Boolean(room.value) && (room.value.isGm || (t.ownerId && t.ownerId === room.value.me))

async function act (type, payload) {
  try {
    return await session.act(type, payload)
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message, timeout: 2500 })
    return undefined
  }
}

function selectToken (id) {
  selectedId.value = id
  if (targetId.value === id) targetId.value = null
  leftTab.value = 'token'
}

function setTarget (id) {
  if (id === selectedId.value) return
  targetId.value = targetId.value === id ? null : id
}

function openEditor (character) {
  $q.dialog({
    component: CharacterEditor,
    componentProps: { character, isGm: room.value.isGm }
  }).onOk(async c => {
    const res = await act('character:save', { character: c })
    if (res?.id) $q.notify({ type: 'positive', message: `บันทึก ${c.name} แล้ว` })
  })
}

function openSheet (character) {
  const canEdit = room.value.isGm || character.ownerId === room.value.me
  $q.dialog({
    component: CharacterSheet,
    componentProps: { characterId: character.id, canEdit, getTargetId: () => targetId.value }
  }).onOk(() => {
    const latest = room.value?.characters[character.id]
    if (latest) openEditor(latest)
  })
}

async function place (c) {
  const res = await act('token:spawnPc', { characterId: c.id, x: 1, y: Math.min(room.value.map.rows - 1, 2) })
  if (res?.id) selectToken(res.id)
}

function removeCharacter (c) {
  $q.dialog({ title: 'ลบตัวละคร', message: `ลบ ${c.name} ถาวร?`, cancel: true, dark: true })
    .onOk(() => act('character:delete', { id: c.id }))
}

async function exportCampaign (opts = {}) {
  const data = await act('room:export', { includePrivateLog: Boolean(opts.includePrivateLog) })
  if (!data) return
  const name = `dying-dawn-${(room.value.name || 'campaign').replace(/[^\p{L}\p{N}_-]+/gu, '_')}-${new Date().toISOString().slice(0, 10)}.json`
  const ok = exportFile(name, JSON.stringify(data, null, 1), { mimeType: 'application/json' })
  $q.notify(ok === true ? { type: 'positive', message: `เซฟแล้ว: ${name}` } : { type: 'negative', message: 'เซฟไฟล์ไม่สำเร็จ' })
}

function importCampaign (payload) {
  if (!payload) return $q.notify({ type: 'negative', message: 'อ่านไฟล์ไม่ได้ (ต้องเป็น .json ที่เซฟจากเกม)' })
  $q.dialog({ title: 'โหลดแคมเปญ', message: 'ตัวละครและแผนที่ปัจจุบันจะถูกแทนที่ทั้งหมด ดำเนินการต่อ?', cancel: true, dark: true })
    .onOk(() => act('room:import', { data: payload }))
}

async function leave () {
  if (session.hosting) {
    $q.dialog({ title: 'ออกจากโต๊ะ', message: 'คุณเป็นเจ้าของห้อง ต้องการปิดห้องด้วยหรือไม่? (ผู้เล่นทุกคนจะหลุด)', dark: true,
      ok: { label: 'ปิดห้อง', color: 'negative' }, cancel: { label: 'แค่กลับหน้าแรก', flat: true } })
      .onOk(async () => { await session.stopHosting(); router.push('/') })
      .onCancel(() => router.push('/'))
    return
  }
  session.disconnect()
  router.push('/')
}
</script>

<style scoped>
.scene-banner {
  background: linear-gradient(90deg, rgba(155, 77, 202, 0.18), transparent);
  border-bottom: 1px solid var(--dawn-line);
  max-height: 96px;
  overflow: auto;
}
</style>

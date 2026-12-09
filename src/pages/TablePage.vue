<template>
  <q-layout view="hHh LpR fFf" class="table-layout" :class="{ 'table-in-room': room }">
    <q-header bordered class="table-header">
      <q-toolbar class="table-toolbar">
        <q-btn v-if="room" flat dense icon="menu" class="toolbar-icon" aria-label="แผงปาร์ตี้และเครื่องมือ" :aria-expanded="leftOpen" @click="leftOpen = !leftOpen">
          <q-tooltip>ปาร์ตี้และเครื่องมือ</q-tooltip>
        </q-btn>
        <DawnEmblem class="room-mark" />
        <div class="room-heading">
          <span v-if="room" class="room-brand">The Dying Dawn</span>
          <div class="room-name ellipsis">{{ room?.name ?? 'The Dying Dawn' }}</div>
        </div>
        <q-space />
        <div class="table-presence" role="status">
          <span class="connection-dot" :class="'bg-' + statusColor" />
          <span class="connection-label">{{ statusLabel }}</span>
          <q-icon v-if="room" name="group" size="17px" />
          <span v-if="room" :aria-label="`ผู้เล่นออนไลน์ ${onlineCount} คน`">{{ onlineCount }}</span>
        </div>
        <div v-if="room" class="table-profile ellipsis">
          <q-icon :name="room.isGm ? 'workspace_premium' : 'person'" size="17px" />
          {{ session.profile.name }}<span v-if="room.isGm"> · GM</span><span v-else-if="session.playerTest"> · ผู้เล่นทดสอบ</span>
        </div>
        <q-btn v-if="room?.isGm && (session.hosting || !session.canHost)" flat dense no-caps icon="group_add" class="toolbar-icon" aria-label="เปิดหน้าต่างทดสอบผู้เล่น" @click="openPlayerTest">
          <span class="gt-sm q-ml-xs">ทดสอบผู้เล่น</span>
          <q-tooltip>เปิดหน้าต่างทดสอบผู้เล่น</q-tooltip>
        </q-btn>
        <q-btn flat dense icon="help_outline" class="toolbar-icon" aria-label="วิธีเล่น" @click="guideOpen = true"><q-tooltip>วิธีเล่น</q-tooltip></q-btn>
        <q-btn flat dense icon="menu_book" class="toolbar-icon" aria-label="คลังข้อมูลโลก"
          :to="{ name: 'codex', state: { openedFromApp: true } }"
        ><q-tooltip>คลังข้อมูลโลก</q-tooltip></q-btn>
        <q-btn flat dense icon="logout" class="toolbar-icon" aria-label="ออกจากโต๊ะ" @click="leave"><q-tooltip>ออกจากโต๊ะ</q-tooltip></q-btn>
        <q-btn v-if="mapReady" flat dense icon="forum" class="toolbar-icon" :class="{ 'toolbar-icon-active': rightOpen }" aria-label="บันทึกการเล่น" :aria-expanded="rightOpen" @click="rightOpen = !rightOpen">
          <q-tooltip>บันทึกการเล่น</q-tooltip>
        </q-btn>
      </q-toolbar>
    </q-header>

    <template v-if="room">
      <q-drawer v-model="leftOpen" side="left" bordered :width="308">
        <div class="column no-wrap full-height">
          <q-tabs v-model="leftTab" class="table-tabs" dense active-color="primary" indicator-color="primary" no-caps>
            <q-tab name="party" icon="groups" label="ปาร์ตี้" :disable="!mapReady" />
            <q-tab name="token" icon="ads_click" label="การกระทำ" :disable="!mapReady" />
            <q-tab v-if="room.isGm" name="gm" icon="workspace_premium" label="GM" />
          </q-tabs>
          <q-scroll-area class="col table-tools-scroll">
            <div class="q-pa-md">
              <PartyPanel v-if="mapReady && leftTab === 'party'" :room="room" :me="room.me"
                @edit="openEditor" @view="openSheet" @place="place" @remove="removeCharacter" @portrait="choosePortrait" />
              <TokenActions
                v-else-if="mapReady && leftTab === 'token'"
                :token="selectedToken" :character="selectedCharacter" :tokens="session.tokensList" :target-id="targetId"
                :can-control="selectedToken ? canControl(selectedToken) : false" :is-gm="room.isGm"
                @act="act" @target="targetId = $event"
              />
              <GmPanel v-else-if="leftTab === 'gm' && room.isGm" :room="room" @act="act" @choose-play-area="choosePlayArea" @export="exportCampaign" @import="importCampaign" />
            </div>
          </q-scroll-area>
        </div>
      </q-drawer>

      <q-drawer v-if="mapReady" v-model="rightOpen" side="right" bordered :width="316">
        <div class="column no-wrap full-height">
          <h2 class="log-heading"><q-icon name="forum" size="19px" /> บันทึกการเล่น</h2>
          <GameLog class="col table-log" :log="room.log" :me="room.me" @chat="t => act('chat', { text: t })" @roll="r => act('roll', r)" />
        </div>
      </q-drawer>

      <q-page-container>
        <q-page class="column no-wrap table-page" :class="{ 'table-with-map': mapReady }" :style-fn="pageStyle">
          <template v-if="mapReady">
            <header class="scene-heading">
              <q-icon name="map" size="22px" />
              <div class="scene-title">
                <div v-if="island" class="scene-island ellipsis">{{ splitName(island.name).th }}</div>
                <h1 class="ellipsis">{{ room.scene.title || 'แผนที่' }}</h1>
              </div>
              <span class="map-size">
                {{ room.map.cols }} × {{ room.map.rows }} ช่อง
                <template v-if="artworkCellPixels"> · {{ artworkCellPixels }} px/ช่อง</template>
              </span>
            </header>
            <CombatTracker :combat="room.combat" :tokens="room.tokens" :settings="room.settings" :is-gm="room.isGm" :me="room.me" @act="act" @select="selectToken" />
            <q-banner v-if="room.scene.text" dense class="scene-banner">
              <div class="prewrap text-body2">{{ room.scene.text }}</div>
            </q-banner>
            <div class="col relative-position map-stage">
              <aside class="table-tool-rail dawn-panel" aria-label="เครื่องมือโต๊ะ">
                <q-btn flat dense :icon="toolsOpen ? 'chevron_right' : 'chevron_left'"
                  :aria-label="toolsOpen ? 'หุบแถบเครื่องมือ' : 'กางแถบเครื่องมือ'"
                  :aria-expanded="toolsOpen" aria-controls="table-tools" @click="toolsOpen = !toolsOpen">
                  <q-tooltip>{{ toolsOpen ? 'หุบแถบเครื่องมือ' : 'กางแถบเครื่องมือ' }}</q-tooltip>
                </q-btn>
                <div v-show="toolsOpen" id="table-tools" ref="toolRail" class="table-tool-content" />
              </aside>
              <BattleMap
                ref="battleMap"
                :tool-rail="toolRail"
                :characters="room.characters"
                @view-character="openSheet"
                :map="room.map" :tokens="session.tokensList" :selected-id="selectedId" :target-id="targetId"
                :current-id="room.combat.currentTokenId" :can-move="canControl" :fog="room.fog" :is-gm="room.isGm"
                :walls="room.walls ?? []" :vision="room.vision ?? ''" :lighting="room.settings.lighting ?? { enabled: false }"
                :custom-artwork-url="session.mapImage.id === room.map.custom?.id ? session.mapImage.url : null"
                @select="selectToken" @target="setTarget" @move="p => act('token:move', p)" @clear="selectedId = null; targetId = null"
                @fog="f => act(f.reveal ? 'fog:reveal' : 'fog:hide', { cells: f.cells })"
                @terrain="p => act('terrain:paint', p)"
                @play-area="p => act('map:play-area', p)"
                @wall="w => act('wall:add', w)" @wall-remove="id => act('wall:remove', { id })"
                @door="id => act('door:toggle', { id })"
                @door-lock="w => act('wall:update', { id: w.id, patch: { locked: !w.locked } })"
              />
              <DiceTray :log="room.log" :tool-rail="toolRail" @roll="r => act('roll', r)" />
            </div>
          </template>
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
import { listCharacters } from '@/game/characterLibrary.js'
import { createRoomPortraits } from '@/game/tokenPortrait.js'
import { splitName } from '@/game/sheet.js'
import { mapArtworkSize } from '@/game/terrain.js'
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
import DawnEmblem from '@/components/DawnEmblem.vue'

const $q = useQuasar()
const router = useRouter()
const session = useSessionStore()
const data = useDataStore()

const leftOpen = ref($q.screen.gt.sm)
const battleMap = ref(null)
const toolRail = ref(null)
const toolsOpen = ref(true)
const rightOpen = ref($q.screen.gt.sm)

function choosePlayArea (size) {
  if ($q.screen.lt.md) leftOpen.value = false
  battleMap.value?.beginAreaSelection(size)
}
const leftTab = ref('party')
const selectedId = ref(null)
const targetId = ref(null)

const GUIDE_SEEN_KEY = 'dawn.guideSeen'
const guideSeen = ref(Boolean(localStorage.getItem(GUIDE_SEEN_KEY)))
const guideOpen = ref(false)
watch(guideOpen, v => {
  if (v || guideSeen.value) return
  guideSeen.value = true
  localStorage.setItem(GUIDE_SEEN_KEY, '1')
})

const room = computed(() => session.room)
const artworkCellPixels = computed(() => room.value?.map && mapArtworkSize(room.value.map)?.cellPixels)
const mapReady = computed(() => Boolean(room.value?.map && room.value.map.ready !== false))
watch([mapReady, () => room.value?.isGm], ([ready, isGm]) => {
  if (!ready) leftTab.value = isGm ? 'gm' : ''
  else if (!leftTab.value || (leftTab.value === 'gm' && !isGm)) leftTab.value = 'party'
}, { immediate: true })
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
  if (mapReady.value && t && t.ownerId === room.value.me) {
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

async function openPlayerTest () {
  try {
    if (session.hosting && window.dawnHost?.openPlayerTest) {
      const result = await window.dawnHost.openPlayerTest()
      if (!result.ok) throw new Error(result.error)
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.set('playtest', 'player')
    url.searchParams.set('room', session.url)
    url.hash = '/'
    window.open(url.href, '_blank', 'noopener')
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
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

async function openEditor (character) {
  const roomAtOpen = room.value?.me
  let libraryCards = []
  let libraryEmptyText = 'ยังไม่มีตัวละครในคลัง'
  if (!character) {
    try {
      libraryCards = (await listCharacters()).sort((a, b) => a.name.localeCompare(b.name, 'th'))
    } catch {
      libraryEmptyText = 'เปิดคลังตัวละครไม่ได้'
    }
  }
  if (!room.value || room.value.me !== roomAtOpen) return
  $q.dialog({
    component: CharacterEditor,
    componentProps: { character, isGm: room.value.isGm, libraryCards, libraryEmptyText }
  }).onOk(async ({ character: edited, libraryId }) => {
    try {
      const card = libraryCards.find(item => item.id === libraryId)
      const libraryProfile = card ? await prepareLibraryProfile(card) : undefined
      const res = await act('character:save', { character: edited, libraryProfile })
      if (res?.id) $q.notify({ type: 'positive', message: `บันทึก ${edited.name} แล้ว` })
    } catch {
      $q.notify({ type: 'negative', message: 'เตรียมรูปหรือร่างแปลงจากคลังไม่ได้' })
    }
  })
}

async function prepareLibraryProfile (card) {
  const portraits = await createRoomPortraits(card)
  const forms = await Promise.all((card.forms ?? []).map(async ({
    id, name, race, characterClass, role, level, stats, abilities, proficiencies, equipment, background, skills,
    portrait: formPortrait, portraitMode, crop
  }) => ({
    id, name, race, characterClass, role, level, stats, abilities, proficiencies, equipment, background, skills,
    ...await createRoomPortraits({ portrait: formPortrait, portraitMode, crop })
  })))
  return { ...portraits, forms }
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

async function choosePortrait (character) {
  try {
    const cards = (await listCharacters()).filter(card => card.portrait || card.forms?.length)
    if (!cards.length && !character.portrait && !character.forms?.length) {
      $q.notify({ type: 'info', message: 'ยังไม่มีการ์ดที่มีรูปหรือร่างแปลงในคลังตัวละคร' })
      return
    }
    const items = cards.map(card => ({ label: card.name, value: card.id }))
    if (character.portrait) items.push({ label: 'เอารูปออกจากโทเคน', value: '' })
    if (character.forms?.length) items.push({ label: 'เอาร่างแปลงออกจากโต๊ะ', value: 'remove-forms' })
    $q.dialog({
      title: 'เลือกรูปและร่างแปลงจากคลังตัวละคร',
      options: { type: 'radio', model: items[0].value, items },
      cancel: true
    }).onOk(async id => {
      try {
        const card = cards.find(item => item.id === id)
        if (id === 'remove-forms') {
          await act('character:portrait', { id: character.id, portrait: character.portrait ?? null, forms: [] })
          return
        }
        const profile = card ? await prepareLibraryProfile(card) : { portrait: null }
        const result = await act('character:portrait', { id: character.id, ...profile })
        if (result?.id && profile.forms?.length) $q.notify({ type: 'positive', message: `เพิ่มร่างแปลง ${profile.forms.length} ร่างแล้ว` })
      } catch {
        $q.notify({ type: 'negative', message: 'เตรียมรูปโปรไฟล์ไม่ได้' })
      }
    })
  } catch {
    $q.notify({ type: 'negative', message: 'เปิดคลังตัวละครไม่ได้' })
  }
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
.table-layout { background: #100e0c; }
.table-in-room {
  background:
    linear-gradient(180deg, rgb(18 15 13 / 74%), rgb(18 15 13 / 84%)),
    #17130f url('../css/dawn-archipelago.png') center / cover no-repeat;
}
.table-header { background: var(--dawn-wood); border-color: var(--dawn-frame); }
.table-toolbar { min-height: var(--dawn-toolbar-height); gap: 8px; padding-inline: 16px; }
.toolbar-icon { min-width: 36px; min-height: 36px; color: #c9b49a; }
.toolbar-icon-active { background: #302318; color: #f4c57c; }
.room-mark {
  flex: 0 0 38px;
  width: 38px;
  height: 38px;
}
.room-heading, .scene-title { min-width: 0; }
.room-brand { display: block; font-family: Georgia, serif; color: #d5a569; font-size: 11px; letter-spacing: .15em; text-transform: uppercase; }
.room-name { color: #f7ead9; font-size: 16px; font-weight: 700; }
.table-presence, .table-profile {
  color: #d3c4b1;
  font-size: 12px;
  padding: 7px 10px;
  border: 1px solid #433326;
  border-radius: 7px;
}
.table-presence { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.table-profile { max-width: 180px; }
.connection-dot { width: 7px; height: 7px; border-radius: 50%; }
.table-layout :deep(.q-drawer) {
  background: transparent;
  border-color: var(--dawn-frame);
}
.table-layout :deep(.q-drawer--mobile) { background: rgb(23 19 15 / 94%); }
.table-tools-scroll :deep(.q-scrollarea__content) { width: 100%; }
.table-tabs, .log-heading { min-height: 52px; border-bottom: 1px solid var(--dawn-line); background: var(--dawn-wood); }
.log-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding-inline: 16px;
  color: #ead7be;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.3;
}
.log-heading .q-icon, .scene-heading > .q-icon { color: #e6af69; }
.table-log { min-height: 0; }
.table-page { min-width: 0; overflow: hidden; }
.table-with-map { background: #17130f; }
.scene-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 18px;
  background: linear-gradient(100deg, #2b2017, #1d1712 75%);
  border-bottom: 1px solid var(--dawn-line);
}
.scene-title { flex: 1; }
.scene-title h1 { margin: 0; color: #f7ead9; font-size: 20px; font-weight: 700; line-height: 1.35; }
.scene-island { color: #d3a475; font-size: 12px; }
.map-size { color: #d3c4b1; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.scene-banner {
  background: #242019;
  border-bottom: 1px solid var(--dawn-line);
  max-height: 96px;
  overflow: auto;
}
.map-stage {
  min-height: 0;
  background: #15110e;
}
.table-tool-rail {
  position: absolute;
  top: 50%;
  right: 8px;
  z-index: 21;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  max-height: calc(100% - 16px);
  padding: 2px;
  background: #211a14;
  color: var(--dawn-brass);
}
.table-tool-rail > .q-btn { flex: none; min-width: 38px; }
.table-tool-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
@media (max-width: 700px) {
  .table-toolbar { gap: 4px; padding-inline: 8px; }
  .table-profile, .connection-label { display: none; }
}
@media (max-width: 420px) {
  .room-mark { display: none; }
  .toolbar-icon { min-width: 32px; }
  .table-presence { padding-inline: 6px; }
}
</style>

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
                :token="selectedToken" :character="selectedCharacter"
                :aiming="aiming?.attackerId === selectedToken?.id ? aiming : null"
                :can-act="canActThisTurn(selectedToken)"
                :move-remaining="remainingWalk(selectedToken)" :planning-walk="planningWalk"
                :walk-used="room.combat.active && room.combat.currentTokenId === selectedToken?.id && room.combat.moveUsed > 0"
                @plan-walk="toggleWalkPlan"
                @cancel-walk="planningWalk = false"
                :can-control="selectedToken ? canControl(selectedToken) : false" :is-gm="room.isGm"
                @act="act" @aim="beginAttack" @cancel-aim="cancelAttack"
              />
              <GmPanel v-else-if="leftTab === 'gm' && room.isGm" :room="room" @act="act" @choose-play-area="choosePlayArea" @place-point="beginPointPlacement" @export="exportCampaign" @import="importCampaign" />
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
            <CombatTracker :combat="room.combat" :tokens="room.tokens" :move-remaining="turnWalkRemaining"
              :is-gm="room.isGm" :me="room.me" @act="act" @select="selectToken" />
            <q-banner v-if="room.scene.text" dense class="scene-banner">
              <div class="prewrap text-body2">{{ room.scene.text }}</div>
            </q-banner>
          </template>
          <section v-if="room.scene.objective" class="scene-banner shrink q-px-md q-py-sm" aria-label="เป้าหมายฉาก">
            <div class="row items-baseline justify-between q-col-gutter-sm" aria-live="polite">
              <div class="text-body2 col">{{ room.scene.objective.title }}</div>
              <span class="text-weight-bold" :class="objectiveComplete ? 'text-positive' : 'text-primary'">
                {{ room.scene.objective.progress }} / {{ room.scene.objective.total }}<template v-if="objectiveComplete"> · สำเร็จ</template>
              </span>
            </div>
            <q-linear-progress rounded class="q-mt-xs" :color="objectiveComplete ? 'positive' : 'primary'"
              :value="room.scene.objective.progress / room.scene.objective.total" aria-label="ความคืบหน้าเป้าหมายฉาก" />
          </section>
          <template v-if="mapReady">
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
                :preview-fog="room.previewFog ?? ''"
                :walls="room.walls ?? []" :vision="room.vision ?? ''" :lighting="room.settings.lighting ?? { enabled: false }"
                :custom-artwork-url="session.mapImage.id === room.map.custom?.id ? session.mapImage.url : null"
                :walk-allowance="walkAllowance" :walking="walking"
                :placing="placingCharacter" :placing-busy="placingBusy"
                :placing-point="Boolean(pointDraft)" :scene-points="room.scene.points ?? []"
                @place-point="placePoint" @select-point="openPoint" @cancel-point="pointDraft = null"
                @place-character="placeAt" @cancel-place="cancelPlacement"
                :aiming="aiming" :attack-cells="attackArea" :eligible-targets="eligibleTargets"
                :area-mode="Boolean(aimRadius)" :effect-cells="effectCells"
                @area-hover="areaHover = $event" @area-center="selectAreaCenter"
                @select="selectToken" @target="setTarget" @walk="confirmWalk" @cancel-aim="cancelAttack" @clear="selectedId = null; targetId = null"
                @fog="f => act(f.reveal ? 'fog:reveal' : 'fog:hide', { cells: f.cells })"
                @terrain="p => act('terrain:paint', p)"
                @play-area="p => act('map:play-area', p)"
                @wall="w => act('wall:add', w)" @wall-remove="id => act('wall:remove', { id })"
                @door="id => act('door:toggle', { id })"
                @door-lock="w => act('wall:update', { id: w.id, patch: { locked: !w.locked } })"
              />
              <div v-if="pointDraft" class="attack-confirm dawn-panel">
                <span>{{ pointDraft.doorId ? 'เลือกช่องติดประตู' : 'เลือกช่องวางจุด' }} · {{ pointDraft.title }}</span>
                <q-btn flat dense no-caps label="ยกเลิก" @click="pointDraft = null" />
              </div>
              <div v-if="aiming" class="attack-confirm dawn-panel">
                <span>{{ aimSkill?.name ?? 'โจมตี' }} · ระยะ {{ attackRange(aimSkill) }} ช่อง</span>
                <template v-if="aimRadius">
                  <span class="text-caption">รัศมี {{ aimRadius }} ช่อง · {{ areaCenter ? 'เลือกศูนย์กลางแล้ว' : 'คลิกเลือกช่องศูนย์กลาง' }}</span>
                  <span v-if="affectedNames.length" class="text-caption">{{ affectedNames.join(', ') }}</span>
                  <span v-else-if="areaCenter" class="text-caption">ไม่มีเป้าหมายในพื้นที่</span>
                </template>
                <span v-else class="text-caption">{{ eligibleTargets.has(targetId) ? room.tokens[targetId]?.name : (eligibleTargets.size ? 'เลือกเป้าหมายบนแผนที่' : 'ไม่มีเป้าหมายในระยะ') }}</span>
                <span v-if="targetCover" class="text-caption text-amber-4">
                  ที่กำบัง +{{ targetCover }} AC · AC รวม {{ room.tokens[targetId].ac + targetCover }}
                </span>
                <q-btn flat dense no-caps label="ยกเลิก" :disable="attacking" @click="cancelAttack" />
                <q-btn unelevated dense no-caps color="primary" label="ยืนยัน" :loading="attacking"
                  :disable="!canConfirmAttack" @click="confirmAttack" />
              </div>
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
    <q-dialog :model-value="Boolean(announcement)" @hide="announcement = null">
      <q-card class="dawn-panel" style="width: 540px; max-width: 90vw">
        <q-card-section>
          <div class="text-caption text-primary">ประกาศฉาก</div>
          <div class="text-h5">{{ announcement?.title || 'ฉากใหม่' }}</div>
          <div v-if="announcement?.text" class="prewrap q-mt-md">{{ announcement.text }}</div>
        </q-card-section>
        <q-card-actions align="right"><q-btn flat no-caps color="primary" label="รับทราบ" v-close-popup /></q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog :model-value="Boolean(activePoint)" @hide="pointId = null">
      <q-card class="dawn-panel" style="width: 380px; max-width: 90vw">
        <q-card-section>
          <div class="text-h6">{{ activePoint?.title }}</div>
          <div class="text-caption q-mt-xs">{{ pointHint }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="ปิด" v-close-popup />
          <q-btn v-if="canUsePoint" unelevated no-caps color="primary" label="ใช้ 1 Action" :loading="pointBusy" @click="usePoint" />
        </q-card-actions>
      </q-card>
    </q-dialog>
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
import { deriveCharacter } from '@/game/rules.js'
import { attackCells, attackCoverBonus, attackRange, canTargetAttack, cellKey, skillArea, skillRadius, walkBudget } from '@/game/tactics.js'
import { combatSkills } from '@/game/characterForms.js'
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
const announcement = ref(null)
watch(() => room.value?.scene.announcementId, (id, previous) => {
  if (id && id !== previous) announcement.value = { ...room.value.scene }
})
const pointDraft = ref(null)
const pointId = ref(null)
const pointBusy = ref(false)
const activePoint = computed(() => room.value?.scene.points?.find(p => p.id === pointId.value))
const pointActor = computed(() => {
  const state = room.value
  return state?.tokens[state.combat.currentTokenId]
})
const pointHint = computed(() => {
  const point = activePoint.value
  const actor = pointActor.value
  if (!point) return ''
  if (point.done) return 'จุดนี้ทำสำเร็จแล้ว'
  if (!actor || !canControl(actor) || actor.down) return 'ใช้ได้ในเทิร์นของตัวละครที่คุณควบคุม'
  if (room.value.combat.actionUsed) return 'ใช้ Action ของเทิร์นนี้แล้ว'
  if (!attackCells(room.value.map, room.value.walls, actor, null).has(cellKey(point.x, point.y))) return 'ต้องอยู่ในระยะ 1 ช่องและไม่มีสิ่งกีดขวาง'
  return ''
})
const canUsePoint = computed(() => Boolean(activePoint.value && !pointHint.value))

function beginPointPlacement (draft) {
  planningWalk.value = false
  cancelAttack()
  cancelPlacement()
  pointDraft.value = draft
  if ($q.screen.lt.md) leftOpen.value = false
}

async function placePoint (cell) {
  if (!pointDraft.value || pointBusy.value) return
  pointBusy.value = true
  try {
    if (await act('scene:point:add', { ...pointDraft.value, ...cell })) pointDraft.value = null
  } finally { pointBusy.value = false }
}

function openPoint (id) {
  if (pointDraft.value || aiming.value || planningWalk.value || placingCharacter.value) return
  pointId.value = id
}

async function usePoint () {
  if (!canUsePoint.value || pointBusy.value) return
  pointBusy.value = true
  try {
    if (await act('scene:point:use', { id: pointId.value, tokenId: pointActor.value.id })) pointId.value = null
  } finally { pointBusy.value = false }
}
const artworkCellPixels = computed(() => room.value?.map && mapArtworkSize(room.value.map)?.cellPixels)
const mapReady = computed(() => Boolean(room.value?.map && room.value.map.ready !== false))
const objectiveComplete = computed(() => {
  const objective = room.value?.scene.objective
  return Boolean(objective && objective.progress === objective.total)
})
watch([mapReady, () => room.value?.isGm], ([ready, isGm]) => {
  if (!ready) leftTab.value = isGm ? 'gm' : ''
  else if (!leftTab.value || (leftTab.value === 'gm' && !isGm)) leftTab.value = 'party'
}, { immediate: true })
const island = computed(() => data.islandById[room.value?.scene?.islandId])
const onlineCount = computed(() => Object.values(room.value?.players ?? {}).filter(p => p.connected).length)
const selectedToken = computed(() => room.value?.tokens[selectedId.value] ?? null)
const selectedCharacter = computed(() => (selectedToken.value?.characterId ? room.value.characters[selectedToken.value.characterId] : null))
const walking = ref(false)
const planningWalk = ref(false)
const placingCharacter = ref(null)
const placingBusy = ref(false)
const aiming = ref(null)
const areaCenter = ref(null)
const areaHover = ref(null)
const attacking = ref(false)
const aimToken = computed(() => room.value?.tokens[aiming.value?.attackerId])
const aimSkill = computed(() => {
  const id = aiming.value?.skillId
  return id ? combatSkills(room.value?.characters[aimToken.value?.characterId]).find(skill => skill.id === id) : null
})
const attackArea = computed(() => aimToken.value && (!aiming.value.skillId || aimSkill.value)
  ? attackCells(room.value.map, room.value.walls ?? [], aimToken.value, aimSkill.value) : new Set())
const aimRadius = computed(() => skillRadius(aimSkill.value))
const effectCells = computed(() => {
  const center = areaCenter.value ?? areaHover.value
  return center && aimRadius.value && attackArea.value.has(cellKey(center.x, center.y))
    ? skillArea(room.value.map, room.value.walls ?? [], center, aimRadius.value) : new Set()
})
const eligibleTargets = computed(() => new Set(aimToken.value ? session.tokensList
  .filter(token => canTargetAttack(aimToken.value, token, aimSkill.value, aimRadius.value ? effectCells.value : attackArea.value)).map(token => token.id) : []))
const affectedNames = computed(() => session.tokensList.filter(token => eligibleTargets.value.has(token.id)).map(token => token.name))
const canConfirmAttack = computed(() => aimRadius.value
  ? Boolean(areaCenter.value && eligibleTargets.value.size)
  : eligibleTargets.value.has(targetId.value))
const targetCover = computed(() => eligibleTargets.value.has(targetId.value)
  ? attackCoverBonus(room.value.map, room.value.walls ?? [], aimToken.value, room.value.tokens[targetId.value], aimSkill.value)
  : 0)
watch([aimToken, aimSkill], ([actor, skill]) => {
  if (aiming.value && (!actor || actor.down || (aiming.value.skillId && !skill))) cancelAttack()
})
watch(() => room.value?.combat?.actionUsed, used => {
  if (used && aiming.value) cancelAttack()
})

function remainingWalk (token) {
  if (!token || !room.value?.combat.active || token.down) return 0
  const character = room.value.characters[token.characterId]
  const speed = character ? deriveCharacter(character).speed : room.value.settings.speed
  return walkBudget(token, room.value.combat, speed)
}

const walkAllowance = computed(() => {
  return planningWalk.value ? remainingWalk(selectedToken.value) : 0
})
const turnWalkRemaining = computed(() => remainingWalk(room.value?.tokens[room.value.combat.currentTokenId]))

function canActThisTurn (token) {
  const combat = room.value?.combat
  return Boolean(token && !token.down &&
    combat?.active && combat.currentTokenId === token.id && !combat.actionUsed)
}

function toggleWalkPlan () {
  if (walking.value || attacking.value || remainingWalk(selectedToken.value) <= 0) return
  cancelAttack()
  cancelPlacement()
  pointDraft.value = null
  planningWalk.value = !planningWalk.value
}

async function confirmWalk (payload) {
  if (walking.value) return
  walking.value = true
  try {
    if (await act('token:walk', payload)) planningWalk.value = false
  } finally {
    walking.value = false
  }
}
const statusColor = computed(() => ({ connected: 'positive', reconnecting: 'warning', connecting: 'info' })[session.status] ?? 'negative')
const statusLabel = computed(() => ({ connected: 'ออนไลน์', reconnecting: 'หลุด...', connecting: 'กำลังต่อ' })[session.status] ?? 'ออฟไลน์')

// tokens can disappear (removed / hidden): drop stale selections
watch(() => room.value?.tokens, tokens => {
  if (selectedId.value && !tokens?.[selectedId.value]) selectedId.value = null
  if (targetId.value && !tokens?.[targetId.value]) targetId.value = null
})

// when it becomes my turn, select my token automatically
watch([() => room.value?.combat?.currentTokenId, () => room.value?.combat?.round], ([id]) => {
  planningWalk.value = false
  if (aiming.value) cancelAttack()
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
  if (selectedId.value !== id) planningWalk.value = false
  selectedId.value = id
  if (targetId.value === id) targetId.value = null
  leftTab.value = 'token'
}

function setTarget (id) {
  if (aiming.value) {
    if (aimRadius.value) {
      const token = room.value?.tokens[id]
      if (token) selectAreaCenter({ x: token.x, y: token.y })
      return
    }
    if (!attacking.value && (id == null || eligibleTargets.value.has(id))) targetId.value = id
    return
  }
  if (id === selectedId.value) return
  targetId.value = targetId.value === id ? null : id
}

function selectAreaCenter (center) {
  if (aiming.value && aimRadius.value && !attacking.value && attackArea.value.has(cellKey(center.x, center.y))) {
    areaCenter.value = center
  }
}

function beginAttack (action) {
  const token = room.value?.tokens[action.attackerId]
  if (!token || !canControl(token) || token.down || attacking.value) return
  if (!canActThisTurn(token)) {
    const combat = room.value.combat
    const message = !combat.active ? 'รอ GM เริ่มเล่นก่อน'
      : combat.currentTokenId === token.id ? 'ใช้ Action ของเทิร์นนี้แล้ว' : 'โจมตีหรือใช้สกิลได้ในเทิร์นของตัวเอง'
    $q.notify({ type: 'info', message })
    return
  }
  selectToken(token.id)
  planningWalk.value = false
  cancelPlacement()
  pointDraft.value = null
  targetId.value = null
  areaCenter.value = null
  areaHover.value = null
  aiming.value = action
  return true
}

function cancelAttack () {
  aiming.value = null
  targetId.value = null
  areaCenter.value = null
  areaHover.value = null
}

async function confirmAttack () {
  if (attacking.value || !aiming.value || !canConfirmAttack.value) return
  attacking.value = true
  try {
    const target = aimRadius.value ? { center: areaCenter.value } : { targetId: targetId.value }
    const result = await act('tactics:attack', { ...aiming.value, ...target })
    if (result) cancelAttack()
  } finally {
    attacking.value = false
  }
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
    componentProps: { characterId: character.id, canEdit, beginAttack }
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

function place (character) {
  if (placingBusy.value || attacking.value) return
  cancelAttack()
  planningWalk.value = false
  selectedId.value = null
  placingCharacter.value = character
  if ($q.screen.lt.md) leftOpen.value = false
}

function cancelPlacement () {
  if (!placingBusy.value) placingCharacter.value = null
}

async function placeAt ({ x, y }) {
  if (!placingCharacter.value || placingBusy.value) return
  placingBusy.value = true
  try {
    const result = await act('token:spawnPc', { characterId: placingCharacter.value.id, x, y, placeOnMap: true })
    if (result?.id) {
      placingCharacter.value = null
      selectToken(result.id)
    }
  } finally {
    placingBusy.value = false
  }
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
.attack-confirm {
  position: absolute;
  z-index: 22;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  width: max-content;
  max-width: calc(100% - 24px);
  padding: 6px 8px;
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

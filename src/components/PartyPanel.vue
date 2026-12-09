<template>
  <div class="q-gutter-y-sm">
    <div class="row items-center">
      <div class="text-subtitle2">ตัวละคร</div>
      <q-space />
      <q-btn dense unelevated color="primary" icon="person_add" label="สร้าง" no-caps @click="$emit('edit', null)" />
    </div>

    <q-card v-for="c in sorted" :key="c.id" flat class="dawn-panel">
      <q-card-section class="q-pa-sm">
        <div class="row items-center no-wrap">
          <q-avatar size="30px" :style="{ background: c.color }" text-color="white" class="q-mr-sm">{{ initialOf(c.name) }}</q-avatar>
          <div class="col party-character-name">
            <div class="text-weight-bold ellipsis">{{ c.name }}</div>
            <div class="text-caption text-dim ellipsis">
              Lv{{ c.level }} · {{ raceName(c.raceId) }} · {{ sourceName(c.source) }} · {{ ownerName(c.ownerId) }}
            </div>
          </div>
          <q-btn flat round dense icon="badge" class="party-character-action" aria-label="ดูการ์ดตัวละคร" @click="$emit('view', c)"><q-tooltip>ดูการ์ดตัวละคร</q-tooltip></q-btn>
          <q-btn v-if="canEdit(c)" flat round dense icon="more_vert" class="party-character-action" aria-label="เมนูตัวละคร">
            <q-menu auto-close>
              <q-list dense style="min-width: 160px">
                <q-item clickable @click="$emit('edit', c)"><q-item-section avatar><q-icon name="edit" /></q-item-section><q-item-section>แก้ไข</q-item-section></q-item>
                <q-item clickable @click="$emit('portrait', c)"><q-item-section avatar><q-icon name="person" /></q-item-section><q-item-section>เลือกรูปและร่างแปลงจากคลัง</q-item-section></q-item>
                <q-item v-if="!onMap(c)" clickable @click="$emit('place', c)"><q-item-section avatar><q-icon name="place" /></q-item-section><q-item-section>วางบนแผนที่</q-item-section></q-item>
                <q-item clickable class="text-negative" @click="$emit('remove', c)"><q-item-section avatar><q-icon name="delete" /></q-item-section><q-item-section>ลบตัวละคร</q-item-section></q-item>
              </q-list>
            </q-menu>
          </q-btn>
        </div>
        <div class="row items-center q-mt-xs text-caption q-gutter-x-sm">
          <span>HP {{ c.hp }}/{{ d(c).maxHp }}</span>
          <span>EP {{ c.ep }}/{{ d(c).maxEp }}</span>
          <span>AC {{ d(c).ac }}</span>
          <span>XP {{ c.xp }}</span>
          <q-icon v-if="c.ultimateUsed" name="bolt" color="grey"><q-tooltip>ใช้ท่าไม้ตายแล้ว</q-tooltip></q-icon>
        </div>
        <q-linear-progress :value="c.hp / d(c).maxHp" color="positive" rounded size="6px" class="q-mt-xs" />
        <q-btn
          v-if="canEdit(c) && !onMap(c)" dense flat no-caps size="sm" color="primary" icon="place" label="วางบนแผนที่"
          class="q-mt-xs" @click="$emit('place', c)"
        />
      </q-card-section>
    </q-card>

    <div v-if="!sorted.length" class="text-center text-dim text-caption q-pa-md">
      ยังไม่มีตัวละคร — กด "สร้าง" เพื่อเริ่มผจญภัย
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useDataStore } from '@/stores/data.js'
import { splitName } from '@/game/sheet.js'
import { deriveCharacter, initialOf } from '@/game/rules.js'

const props = defineProps({
  room: { type: Object, required: true },
  me: { type: String, required: true }
})
defineEmits(['edit', 'view', 'place', 'remove', 'portrait'])

const data = useDataStore()

const sorted = computed(() => Object.values(props.room.characters)
  .sort((a, b) => (b.ownerId === props.me) - (a.ownerId === props.me) || a.name.localeCompare(b.name, 'th')))

const d = c => deriveCharacter(c)
const canEdit = c => props.room.isGm || c.ownerId === props.me
const onMap = c => Object.values(props.room.tokens).some(t => t.characterId === c.id)
const raceName = id => splitName(data.raceById[id]?.name ?? id).th
const sourceName = id => splitName(data.sourceById[id]?.name ?? id).th
const ownerName = id => props.room.players[id]?.name ?? '—'
</script>

<style scoped>
.party-character-name { min-width: 0; }
.party-character-action { flex: none; }
</style>

<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="lobby-header" bordered>
      <q-toolbar class="lobby-toolbar">
        <q-btn flat no-caps to="/" class="q-pl-none">
          <DawnEmblem class="lobby-emblem q-mr-sm" />
          <span class="font-title lobby-wordmark">The Dying Dawn</span>
        </q-btn>
        <q-space />
        <q-btn flat no-caps icon="help_outline" class="lobby-link" aria-label="วิธีเล่น" @click="guideOpen = true"><span class="q-ml-sm gt-xs">วิธีเล่น</span><q-tooltip>วิธีเล่น</q-tooltip></q-btn>
        <q-btn v-if="$route.name !== 'codex'" flat no-caps icon="menu_book" class="lobby-link"
          aria-label="คลังข้อมูลโลก" :to="{ name: 'codex', state: { openedFromApp: true } }"
        ><span class="q-ml-sm gt-xs">คลังข้อมูลโลก</span><q-tooltip>คลังข้อมูลโลก</q-tooltip></q-btn>
        <q-btn
          v-if="session.connected"
          unelevated no-caps color="primary" icon="casino" label="กลับไปที่โต๊ะ" to="/table" class="q-ml-sm"
        />
        <DataStatus class="q-ml-md" />
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <HowToPlay v-model="guideOpen" />
  </q-layout>
</template>

<script setup>
import { ref } from 'vue'
import DataStatus from '@/components/DataStatus.vue'
import HowToPlay from '@/components/HowToPlay.vue'
import DawnEmblem from '@/components/DawnEmblem.vue'
import { useSessionStore } from '@/stores/session.js'

const session = useSessionStore()
const guideOpen = ref(false)
</script>

<style scoped>
.lobby-header {
  border-color: var(--dawn-frame);
  background: var(--dawn-wood);
  box-shadow: inset 0 -3px #150e0a, 0 3px 12px #0006;
}
.lobby-toolbar { min-height: var(--dawn-toolbar-height); }
.lobby-emblem { width: 39px; height: 39px; flex: none; }
.lobby-wordmark { color: var(--dawn-brass); font-size: clamp(.85rem, 2vw, 1.16rem); }
.lobby-link { color: #dfc7a8; }
@media (max-width: 420px) {
  .lobby-toolbar { padding-inline: 6px; }
  .lobby-emblem { width: 28px; height: 28px; }
  .lobby-link { padding-inline: 5px; }
}
</style>

<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="bg-transparent" bordered style="border-color: var(--dawn-line)">
      <q-toolbar>
        <q-btn flat no-caps to="/" class="q-pl-none">
          <q-icon name="wb_twilight" color="primary" size="28px" class="q-mr-sm" />
          <span class="font-title text-h6 dawn-title-glow">The Dying Dawn</span>
        </q-btn>
        <q-space />
        <q-btn flat no-caps icon="help_outline" label="วิธีเล่น" @click="guideOpen = true" />
        <q-btn flat no-caps icon="menu_book" label="คลังข้อมูลโลก" to="/codex" />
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
import { useSessionStore } from '@/stores/session.js'

const session = useSessionStore()
const guideOpen = ref(false)
</script>

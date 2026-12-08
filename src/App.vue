<template>
  <router-view />
</template>

<script setup>
import { useQuasar } from 'quasar'
import { tableIcon } from '@/game/tableIcons.js'

useQuasar().iconMapFn = tableIcon
</script>

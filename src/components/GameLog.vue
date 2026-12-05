<template>
  <div class="column no-wrap full-height">
    <div ref="scrollRef" class="col scroll q-pa-sm log-list">
      <div v-for="e in log" :key="e.id" class="log-entry" :class="`log-${e.type}`">
        <template v-if="e.type === 'roll'">
          <div class="row items-center no-wrap">
            <q-icon name="casino" size="16px" class="q-mr-xs" />
            <b>{{ e.from }}</b>
            <span v-if="e.label" class="q-ml-xs text-dim">· {{ e.label }}</span>
            <q-badge v-if="e.secret" color="purple" class="q-ml-xs">ลับ</q-badge>
            <q-space />
            <span class="roll-total" :class="{ crit: e.nat === 20, fumble: e.nat === 1 }">{{ e.total }}</span>
          </div>
          <div class="text-caption text-dim">{{ e.expr }} → {{ e.detail }}</div>
        </template>
        <template v-else-if="e.type === 'chat'">
          <b :class="e.fromId === me ? 'text-primary' : 'text-secondary'">{{ e.from }}:</b>
          <span class="prewrap q-ml-xs" :class="{ 'text-purple-3': e.visibleTo }">{{ e.text }}</span>
        </template>
        <template v-else-if="e.type === 'narration'">
          <div class="prewrap narration">{{ e.text }}</div>
        </template>
        <template v-else-if="e.type === 'action'">
          <div>{{ e.text }}</div>
          <div v-if="e.detail" class="text-caption text-dim">{{ e.detail }}</div>
        </template>
        <template v-else>
          <span class="text-dim">{{ e.text }}</span>
        </template>
      </div>
    </div>

    <div class="q-pa-sm" style="border-top: 1px solid var(--dawn-line)">
      <div class="row q-gutter-xs q-mb-xs">
        <q-btn
          v-for="d in quickDice" :key="d" dense unelevated size="sm" color="dark" :label="d" no-caps
          @click="send({ expr: d })"
        />
        <q-space />
        <q-btn dense flat size="sm" :icon="secret ? 'visibility_off' : 'visibility'" :color="secret ? 'purple-4' : 'grey'" @click="secret = !secret">
          <q-tooltip>{{ secret ? 'ทอยลับ (เห็นเฉพาะคุณกับ GM)' : 'ทอยเปิดเผย' }}</q-tooltip>
        </q-btn>
      </div>
      <q-input
        v-model="text" dense outlined dark placeholder="แชท หรือ /r 1d20+3 · /gm กระซิบ GM" maxlength="500"
        @keyup.enter="sendText"
      >
        <template #append><q-btn flat round dense icon="send" @click="sendText" /></template>
      </q-input>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'

const props = defineProps({
  log: { type: Array, required: true },
  me: { type: String, default: null }
})
const emit = defineEmits(['chat', 'roll'])

const scrollRef = ref(null)
const text = ref('')
const secret = ref(false)
const quickDice = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', '2d20kh1', '2d20kl1']

function scrollToEnd () {
  nextTick(() => {
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}
watch(() => props.log.length, scrollToEnd)
onMounted(scrollToEnd)

function send ({ expr }) {
  emit('roll', { expr, secret: secret.value })
}

function sendText () {
  const t = text.value.trim()
  if (!t) return
  const m = /^\/(r|roll)\s+(.+)$/i.exec(t)
  if (m && secret.value) emit('roll', { expr: m[2], secret: true })
  else emit('chat', t)
  text.value = ''
}
</script>

<style scoped lang="scss">
.log-list { font-size: 0.9rem; }
.log-entry {
  padding: 4px 6px;
  margin-bottom: 4px;
  border-radius: 6px;
  line-height: 1.4;
}
.log-roll { background: rgba(255, 255, 255, 0.04); border-left: 3px solid var(--dawn-gold); }
.log-action { background: rgba(217, 115, 79, 0.08); border-left: 3px solid var(--dawn-ember); }
.log-narration { background: rgba(155, 77, 202, 0.10); border-left: 3px solid #9b4dca; }
.narration { font-style: italic; }
.log-system { font-size: 0.8rem; padding: 2px 6px; }
.roll-total {
  font-size: 1.25rem;
  font-weight: 800;
  color: #f6c46a;
  &.crit { color: #69f0ae; text-shadow: 0 0 8px #69f0ae; }
  &.fumble { color: #ff5252; }
}
</style>

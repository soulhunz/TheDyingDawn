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
          <div v-if="e.dice?.length" class="row q-gutter-xs q-mt-none">
            <DieFace v-for="(f, i) in e.dice" :key="i" :sides="f.sides" :value="f.value" :kept="f.kept" :size="22" />
          </div>
          <div class="text-caption text-dim">{{ e.expr }} → {{ e.detail }}</div>
        </template>
        <template v-else-if="e.type === 'chat'">
          <b :class="e.fromId === me ? 'text-primary' : 'text-secondary'">{{ e.from }}:</b>
          <span class="prewrap q-ml-xs" :class="{ 'text-purple-3': e.visibleTo }">{{ e.text }}</span>
        </template>
        <template v-else-if="e.type === 'narration'">
          <div class="prewrap narration"><q-icon name="auto_stories" class="q-mr-xs" />{{ logText(e.text) }}</div>
        </template>
        <ChatCard v-else-if="e.type === 'action' && e.card" :card="e.card" :secret="Boolean(e.visibleTo)" />
        <template v-else-if="e.type === 'action'">
          <div><q-icon v-if="logIcon(e.text)" :name="logIcon(e.text)" class="q-mr-xs" />{{ logText(e.text) }}</div>
          <div v-if="e.detail" class="text-caption text-dim">{{ e.detail }}</div>
        </template>
        <template v-else>
          <span class="text-dim"><q-icon v-if="logIcon(e.text)" :name="logIcon(e.text)" class="q-mr-xs" />{{ logText(e.text) }}</span>
        </template>
      </div>
    </div>

    <div class="q-pa-sm" style="border-top: 1px solid var(--dawn-line)">
      <div class="row items-center q-gutter-xs q-mb-xs">
        <button v-for="s in quickDice" :key="s" type="button" class="quick-die" @click="send({ expr: `1d${s}` })">
          <DieFace :sides="s" :value="s" :size="28" />
          <q-tooltip>ทอย d{{ s }}</q-tooltip>
        </button>
        <q-btn dense flat no-caps size="sm" color="green-4" label="ได้เปรียบ" @click="send({ expr: '2d20kh1' })" />
        <q-btn dense flat no-caps size="sm" color="red-4" label="เสียเปรียบ" @click="send({ expr: '2d20kl1' })" />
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
import ChatCard from '@/components/ChatCard.vue'
import DieFace from '@/components/DieFace.vue'

// Older campaign saves included these glyphs at the start of system messages.
const logIcons = {
  '👑': 'workspace_premium', '🎲': 'casino', '⚔️': 'dawn_blades', '📜': 'auto_stories',
  '💾': 'save', '📂': 'archive', '🌫️': 'cloud', '☀️': 'wb_sunny', '💀': 'pest_control',
  '💚': 'healing', '🏳️': 'flag', '🏕️': 'bedtime', '☕': 'coffee', '🚪': 'sensor_door',
  '🕯️': 'flashlight_on', '🧑': 'person', '👹': 'pest_control', '👁️': 'visibility'
}
const logGlyph = new RegExp(`^(${Object.keys(logIcons).join('|')})\\s*`, 'u')
const logIcon = text => logIcons[text?.match(logGlyph)?.[1]]
const logText = text => text?.replace(logGlyph, '')

const props = defineProps({
  log: { type: Array, required: true },
  me: { type: String, default: null }
})
const emit = defineEmits(['chat', 'roll'])

const scrollRef = ref(null)
const text = ref('')
const secret = ref(false)
const quickDice = [4, 6, 8, 10, 12, 20]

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
.quick-die {
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  transition: transform 0.12s;
  &:hover { transform: translateY(-2px) rotate(-8deg); }
}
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

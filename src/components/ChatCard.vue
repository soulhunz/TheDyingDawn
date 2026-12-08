<template>
  <div class="chat-card" :class="`card-${card.kind}`">
    <div class="card-head row items-center no-wrap">
      <q-icon :name="KIND[card.kind]?.icon ?? 'bolt'" size="18px" class="q-mr-xs" />
      <div class="col ellipsis text-weight-bold">{{ card.title }}</div>
      <q-badge v-if="card.tier" outline color="amber-4" class="q-ml-xs">T{{ card.tier }}</q-badge>
      <q-badge v-if="card.cost" color="info" class="q-ml-xs">-{{ card.cost }} EP</q-badge>
      <q-badge v-if="secret" color="purple" class="q-ml-xs">ลับ</q-badge>
    </div>

    <div class="card-body">
      <div class="text-caption text-dim ellipsis">
        {{ card.actor }}<template v-if="card.target"> <q-icon name="arrow_forward" size="12px" /> {{ card.target }}</template>
      </div>

      <div v-if="card.roll" class="row items-center q-mt-xs">
        <div class="col">
          <div class="text-caption text-dim">{{ card.kind === 'check' ? 'ผลทอย' : 'ทอยโจมตี' }}</div>
          <div class="big-num" :class="{ crit: card.roll.nat === 20, fumble: card.roll.nat === 1 }">{{ card.roll.total }}</div>
        </div>
        <div v-if="card.roll.vs != null" class="col text-center">
          <div class="text-caption text-dim">AC</div>
          <div class="text-h6">{{ card.roll.vs }}</div>
        </div>
        <div v-if="card.outcome" class="col text-right">
          <q-chip dense square :color="OUTCOME[card.outcome].color" text-color="white" class="q-ma-none">{{ OUTCOME[card.outcome].label }}</q-chip>
        </div>
      </div>

      <div v-if="card.damage" class="result-box row items-center q-mt-xs">
        <q-icon name="local_fire_department" color="deep-orange-4" size="18px" />
        <span class="q-ml-xs">ดาเมจ</span>
        <q-space />
        <span class="big-num dmg">{{ card.damage.total }}</span>
      </div>
      <div v-if="card.amount" class="result-box row items-center q-mt-xs">
        <q-icon name="favorite" color="positive" size="18px" />
        <span class="q-ml-xs">ฟื้นฟู HP</span>
        <q-space />
        <span class="big-num heal">+{{ card.amount.total }}</span>
      </div>

      <div v-if="card.effect" class="text-caption q-mt-xs effect">{{ card.effect }}</div>
      <div v-if="card.kind === 'effect'" class="text-caption text-dim q-mt-xs">GM เป็นผู้ตัดสินผล</div>

      <div v-if="rollDetails.length" class="q-mt-xs">
        <a class="text-caption text-primary cursor-pointer" @click="open = !open">{{ open ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดการทอย' }}</a>
        <div v-if="open" class="text-caption text-dim">
          <div v-for="l in rollDetails" :key="l">{{ l }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  card: { type: Object, required: true },
  secret: { type: Boolean, default: false }
})

const KIND = {
  attack: { icon: 'sports_kabaddi' },
  skill: { icon: 'auto_fix_high' },
  heal: { icon: 'healing' },
  effect: { icon: 'auto_awesome' },
  check: { icon: 'casino' }
}
const OUTCOME = {
  crit: { label: 'คริติคอล!', color: 'green-7' },
  hit: { label: 'โดน', color: 'deep-orange-8' },
  miss: { label: 'พลาด', color: 'blue-grey-7' },
  fumble: { label: 'พลาดอย่างแรง', color: 'red-9' }
}

const open = ref(false)
const rollDetails = computed(() => [
  props.card.roll && `${props.card.kind === 'check' ? 'ทอย' : 'โจมตี'} ${props.card.roll.detail}`,
  props.card.damage && `ดาเมจ ${props.card.damage.detail}`,
  props.card.amount && `รักษา ${props.card.amount.detail}`
].filter(Boolean))
</script>

<style scoped lang="scss">
.chat-card {
  border: 1px solid var(--dawn-line);
  border-radius: 8px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.25);
}
.card-head {
  padding: 4px 8px;
  background: linear-gradient(90deg, rgba(217, 115, 79, 0.45), rgba(217, 115, 79, 0.08));
}
.card-skill .card-head { background: linear-gradient(90deg, rgba(155, 77, 202, 0.5), rgba(155, 77, 202, 0.08)); }
.card-heal .card-head { background: linear-gradient(90deg, rgba(76, 175, 80, 0.45), rgba(76, 175, 80, 0.08)); }
.card-effect .card-head { background: linear-gradient(90deg, rgba(0, 150, 136, 0.45), rgba(0, 150, 136, 0.08)); }
.card-check .card-head { background: linear-gradient(90deg, rgba(246, 196, 106, 0.4), rgba(246, 196, 106, 0.06)); }
.card-body { padding: 6px 8px; }
.big-num {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.1;
  color: #f6c46a;
  &.crit { color: #69f0ae; text-shadow: 0 0 8px #69f0ae; }
  &.fumble { color: #ff5252; }
  &.dmg { color: #ff8a65; font-size: 1.25rem; }
  &.heal { color: #69f0ae; font-size: 1.25rem; }
}
.result-box {
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.05);
}
.effect { white-space: pre-wrap; opacity: 0.85; }
</style>

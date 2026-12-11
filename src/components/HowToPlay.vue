<template>
  <q-dialog v-model="open" :maximized="$q.screen.lt.sm" aria-labelledby="guide-title">
    <q-card class="guide">
      <q-card-section class="guide-cover row items-center no-wrap">
        <DawnEmblem class="guide-emblem" />
        <h2 id="guide-title" class="font-title q-ml-sm">วิธีเล่น The Dying Dawn</h2>
        <q-space />
        <q-btn flat round dense icon="close" aria-label="ปิดคู่มือ" v-close-popup />
      </q-card-section>

      <q-tabs v-model="tab" dense no-caps align="left" class="guide-tabs" outside-arrows mobile-arrows>
        <q-tab v-for="t in TABS" :key="t.id" :name="t.id" :icon="t.icon" :label="t.label" />
      </q-tabs>

      <q-tab-panels v-model="tab" class="bg-transparent guide-body">
        <q-tab-panel v-for="t in TABS" :key="t.id" :name="t.id">
          <div class="guide-intro q-mb-md">{{ t.intro }}</div>
          <div v-for="(s, i) in t.steps" :key="i" class="row no-wrap q-mb-md">
            <div class="step-num">{{ i + 1 }}</div>
            <div class="col q-ml-md">
              <div class="text-subtitle2">
                <q-icon v-if="s.icon" :name="s.icon" class="step-icon q-mr-xs" />{{ s.title }}
              </div>
              <div class="text-body2 step-text">{{ s.text }}</div>
            </div>
          </div>
          <q-banner v-if="t.tip" dense rounded class="tip q-mt-sm">
            <template #avatar><q-icon name="lightbulb" class="step-icon" /></template>
            {{ t.tip }}
          </q-banner>
        </q-tab-panel>
      </q-tab-panels>

      <q-card-actions align="between" class="guide-footer">
        <q-btn flat no-caps icon="chevron_left" label="ก่อนหน้า" :disable="index === 0" @click="move(-1)" />
        <span class="text-caption">{{ index + 1 }} / {{ TABS.length }}</span>
        <q-btn v-if="index < TABS.length - 1" unelevated no-caps color="primary" icon-right="chevron_right" label="ถัดไป" @click="move(1)" />
        <q-btn v-else unelevated no-caps color="primary" icon="check" label="เข้าใจแล้ว" v-close-popup />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import DawnEmblem from '@/components/DawnEmblem.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  startTab: { type: String, default: 'start' }
})
const emit = defineEmits(['update:modelValue'])

const open = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v)
})

const TABS = [
  {
    id: 'start',
    icon: 'login',
    label: 'เริ่มต้น',
    intro: 'เกมนี้มีคนหนึ่งเป็น GM (ผู้คุมเกม เล่าเรื่องและคุมศัตรู) ส่วนคนอื่นเป็นผู้เล่นที่บังคับตัวละครของตัวเอง',
    steps: [
      { icon: 'castle', title: 'GM เปิดห้อง', text: 'ที่หน้าแรก ใส่ชื่อ แล้วกด "เปิดห้องและเข้าเป็น GM" เครื่องของ GM จะเป็นเซิร์ฟเวอร์ของเกม' },
      { icon: 'share', title: 'ส่งที่อยู่ให้เพื่อน', text: 'ในกล่องเปิดห้องจะมีรายการที่อยู่ เช่น 192.168.1.20:3999 (วง Wi-Fi/LAN), Hamachi หรือ ZeroTier ส่งอันที่เพื่อนเข้าถึงได้ให้เพื่อน' },
      { icon: 'group_add', title: 'ผู้เล่นเข้าร่วม', text: 'เพื่อนใส่ชื่อ วางที่อยู่ในช่อง "ที่อยู่ห้อง / รหัสห้อง" ใส่รหัสผ่านถ้ามี แล้วกด "เข้าร่วม"' },
      { icon: 'save', title: 'เกมบันทึกเองตลอด', text: 'ทุกการกระทำถูกบันทึกอัตโนมัติ ปิดแอปแล้วเปิดใหม่ GM กด "เล่นต่อ" ได้เลย' }
    ],
    tip: 'ปุ่ม ? มุมขวาบนของโต๊ะ เปิดคู่มือนี้ได้ตลอดเวลา'
  },
  {
    id: 'screen',
    icon: 'dashboard',
    label: 'หน้าจอโต๊ะ',
    intro: 'หน้าจอโต๊ะแบ่งเป็น 3 ส่วน: แผงซ้าย แผนที่ตรงกลาง และแชทด้านขวา',
    steps: [
      { icon: 'menu', title: 'แผงปาร์ตี้และเครื่องมือ', text: 'มี 3 แท็บ: "ปาร์ตี้" (รายชื่อและสร้างตัวละคร) "การกระทำ" (โจมตี ใช้สกิล ปรับ HP ของโทเคนที่เลือก) และ "GM" (เห็นเฉพาะ GM)' },
      { icon: 'map', title: 'แผนที่ตรงกลาง', text: 'เมื่อถึงเทิร์น คลิกฐานโทเคนและกดเลือกเดิน แล้วเลือกช่องที่ไฮไลต์เพื่อดูเส้นทางก่อนยืนยัน ใช้ปุ่ม − / + ในแถบเครื่องมือข้างแชทเพื่อซูม' },
      { icon: 'casino', title: 'แถบเต๋ามุมซ้ายล่าง', text: 'กดรูปเต๋าเพื่อทอยได้ทันที (ดูแท็บ "ทอยเต๋า")' },
      { icon: 'forum', title: 'บันทึกการเล่นด้านขวา', text: 'ผลการทอย ผลการโจมตี และข้อความทุกอย่างจะขึ้นที่นี่ พิมพ์คุยกับเพื่อนได้' },
      { icon: 'sports_martial_arts', title: 'แถบด้านบนแผนที่', text: 'บอกว่าตอนนี้เป็นโหมดสำรวจหรือกำลังต่อสู้ และเป็นตาของใคร' }
    ]
  },
  {
    id: 'character',
    icon: 'person_add',
    label: 'ตัวละคร',
    intro: 'ผู้เล่นแต่ละคนต้องมีตัวละครของตัวเองก่อนเริ่มผจญภัย',
    steps: [
      { icon: 'person_add', title: 'สร้างตัวละคร', text: 'แผงซ้าย แท็บ "ปาร์ตี้" กดปุ่ม "สร้าง" เลือกเผ่าพันธุ์ ใส่ค่าความสามารถ อาวุธ และสกิล ระบบคำนวณ HP, EP, AC และโบนัสโจมตีให้เอง' },
      { icon: 'place', title: 'วางลงแผนที่', text: 'กด "วางบนแผนที่" ที่การ์ดตัวละคร จะมีโทเคนของคุณขึ้นบนแผนที่' },
      { icon: 'badge', title: 'เปิดชีทตัวละคร', text: 'กดไอคอนบัตรที่ตัวละคร ชีทมี 4 แท็บ: หลัก (ค่าสถานะ/ทอยเช็ก) สกิล ไอเทม และโน้ต' },
      { icon: 'lock', title: 'ค่าที่ GM ดูแล', text: 'เลเวล XP HP EP ค่าความสามารถ และเกราะ ผู้เล่นแก้เองไม่ได้ เพื่อกันการโกง ต้องให้ GM ปรับให้' }
    ]
  },
  {
    id: 'explore',
    icon: 'explore',
    label: 'สำรวจ',
    intro: 'นอกการต่อสู้ ทุกคนเดิน คุย และทอยเช็กได้อิสระ GM เป็นคนเล่าว่าเกิดอะไรขึ้น',
    steps: [
      { icon: 'open_with', title: 'เดิน', text: 'เลือกโทเคนและช่องปลายทาง แล้วกดยืนยันการเดิน เส้นทางจะอ้อมกำแพง ประตูปิด โทเคนอื่น และช่องห้ามเดิน' },
      { icon: 'sensor_door', title: 'เปิดประตู', text: 'ยืนติดประตูแล้วคลิกที่ประตู ประตูที่ GM ล็อกไว้จะเปิดไม่ได้' },
      { icon: 'visibility', title: 'การมองเห็น', text: 'ถ้า GM เปิดระบบแสง คุณจะเห็นเฉพาะส่วนที่ตัวละครมองเห็นจริง ในที่มืดต้องมีคบเพลิงหรือมองเห็นในที่มืดได้' },
      { icon: 'fitness_center', title: 'ทอยเช็ก', text: 'GM อาจขอให้ทอย เช่น "ทอย DEX ปีนกำแพง" เปิดชีท แล้วกดที่ค่าความสามารถนั้น ระบบจะทอย d20 + โบนัสให้' },
      { icon: 'chat', title: 'คุยในแชท', text: 'พิมพ์ข้อความตามปกติ หรือพิมพ์ /gm ข้อความ เพื่อกระซิบถึง GM คนเดียว' }
    ]
  },
  {
    id: 'dice',
    icon: 'casino',
    label: 'ทอยเต๋า',
    intro: 'ผลเต๋าทุกครั้งเซิร์ฟเวอร์ของ GM เป็นคนทอย จึงยุติธรรมและโกงไม่ได้ ภาพเต๋าบนจอเป็นแค่การแสดงผล',
    steps: [
      { icon: 'casino', title: 'แถบเต๋ามุมซ้ายล่าง', text: 'กด d4 / d6 / d8 / d10 / d12 / d20 / d100 เพื่อทอยเต๋าลูกนั้นหนึ่งลูก' },
      { icon: 'thumb_up', title: 'ได้เปรียบ / เสียเปรียบ', text: '"ได้เปรียบ" ทอย d20 สองลูกเอาลูกที่สูงกว่า "เสียเปรียบ" เอาลูกที่ต่ำกว่า ใช้เมื่อ GM บอก' },
      { icon: 'visibility_off', title: 'ทอยลับ', text: 'กดไอคอนรูปตาในแถบเต๋า ผลจะเห็นแค่คุณกับ GM' },
      { icon: 'keyboard', title: 'พิมพ์สูตรเอง', text: 'พิมพ์ในแชท เช่น /r 1d20+3 หรือ /r 2d6+1 หรือ /r 4d6kh3 (ทอย 4 ลูกเก็บ 3 ลูกสูงสุด)' },
      { icon: 'view_in_ar', title: 'เต๋า 3D / 2D / ปิด', text: 'ปุ่มท้ายแถบเต๋าใช้สลับแบบแอนิเมชัน ถ้าเครื่องช้า เลือก 2D หรือปิดได้' }
    ]
  },
  {
    id: 'combat',
    icon: 'dawn_blades',
    label: 'ต่อสู้',
    intro: 'เมื่อเจอศัตรู GM จะเริ่มการต่อสู้ ทุกคนผลัดกันเล่นทีละตาตามลำดับ',
    steps: [
      { icon: 'format_list_numbered', title: 'GM เริ่มเล่น', text: 'GM กด "เริ่มเล่น" ระบบทอยลำดับ Initiative ให้ทุกโทเคน แถบด้านบนจะบอกว่าเป็นตาของใคร' },
      { icon: 'my_location', title: 'เลือกเป้าหมาย', text: 'เมื่อถึงตาคุณ ระบบจะเลือกโทเคนของคุณและเปิดแท็บ "การกระทำ" ให้เอง คลิกขวาที่โทเคนศัตรูเพื่อตั้งเป็นเป้าหมาย หรือเลือกจากช่อง "เป้าหมาย"' },
      { icon: 'gavel', title: 'โจมตีหรือใช้สกิล', text: 'ในแท็บ "การกระทำ" กด "โจมตี" หรือกดชื่อสกิล (กดจากชีทตัวละครก็ได้) ระบบทอย d20 + โบนัส ถ้าได้เท่ากับหรือมากกว่า AC ของเป้าหมายถือว่าโดน แล้วทอยดาเมจและหัก HP ให้เอง ผลขึ้นเป็นการ์ดในแชท' },
      { icon: 'bolt', title: 'พลังงาน (EP)', text: 'สกิลใช้ EP ตามระดับ (tier 1 = 1, 2 = 2, 3 = 3, 4 = 5, 5 = 8) ท่าไม้ตายใช้ได้ 1 ครั้งต่อการพักยาว สกิลติดตัวทำงานเองไม่ต้องกด' },
      { icon: 'skip_next', title: 'จบเทิร์น', text: 'ทำเสร็จแล้วกด "จบเทิร์น" ที่แถบด้านบน เพื่อส่งตาให้คนถัดไป' }
    ],
    tip: 'ทอยได้ 20 ธรรมชาติ = คริติคอล (โดนแน่และดาเมจแรงขึ้น) ได้ 1 = พลาดเสมอ HP เหลือ 0 = หมดสติ'
  },
  {
    id: 'gm',
    icon: 'workspace_premium',
    label: 'สำหรับ GM',
    intro: 'เครื่องมือ GM อยู่ในแผงซ้าย แท็บ "GM" ผู้เล่นมองไม่เห็นแท็บนี้',
    steps: [
      { icon: 'theaters', title: 'ประกาศฉาก', text: 'ในหัวข้อ "ฉาก & เล่าเรื่อง" ตั้งชื่อฉากและเขียนบรรยาย แล้วกด "ประกาศฉาก" ทุกคนจะเห็น' },
      { icon: 'pest_control', title: 'เรียกศัตรู', text: 'หัวข้อ "เรียกศัตรู / NPC" เลือกมอนสเตอร์หรือสร้างเอง แล้วกด "วางบนแผนที่" ติ๊ก "ซ่อน" ไว้ก่อนถ้ายังไม่อยากให้ผู้เล่นเห็น' },
      { icon: 'border_style', title: 'แผนที่ กำแพง และหมอก', text: 'แถบเครื่องมือข้างแชทใช้วาดกำแพง (คลิกเป็นจุด ๆ คลิกขวาเพื่อหยุด) วางประตู และลบ ในหัวข้อ "แผนที่" เปิดหมอกหรือระบบแสงได้' },
      { icon: 'preview', title: 'ดูแบบผู้เล่น', text: 'ปุ่มรูปตาบนแถบเครื่องมือแผนที่ ใช้เช็กว่าผู้เล่นเห็นอะไรบ้าง' },
      { icon: 'military_tech', title: 'พักและแจก XP', text: 'หลังสู้เสร็จ กดธงเพื่อจบการต่อสู้ แล้วใช้หัวข้อ "พัก / ค่าประสบการณ์" — พักสั้นฟื้น EP, พักยาวฟื้นทุกอย่าง, แจก XP จากศัตรูที่ล้ม' },
      { icon: 'save', title: 'เซฟ', text: 'หัวข้อ "ห้อง & เซฟแคมเปญ" บันทึกเป็นช่องเซฟ หรือเซฟลงไฟล์เพื่อย้ายเครื่อง' }
    ],
    tip: 'ลำดับการเล่นทั่วไป: ประกาศฉาก → ผู้เล่นสำรวจ/ทอยเช็ก → เจอศัตรู เริ่มต่อสู้ → จบการต่อสู้ → พัก แจก XP → ฉากต่อไป'
  }
]

const tab = ref(props.startTab)
const index = computed(() => Math.max(0, TABS.findIndex(t => t.id === tab.value)))

function move (d) {
  tab.value = TABS[Math.min(TABS.length - 1, Math.max(0, index.value + d))].id
}

watch(() => props.modelValue, v => { if (v) tab.value = props.startTab })
</script>

<style scoped lang="scss">
.guide {
  width: 760px;
  max-width: 95vw;
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  background: var(--dawn-paper);
  color: var(--dawn-paper-ink);
  border: 2px solid #845b39;
  border-radius: 13px 13px 9px 9px;
  box-shadow: 0 4px #92724e, 0 7px #3b2417, 0 18px 48px #000a;
}
.guide-cover, .guide-tabs, .guide-footer { flex: none; }
.guide-cover { padding: 10px 14px; color: #ffe0aa; background: linear-gradient(110deg, #432b1c, #281911); }
.guide-cover h2 { margin-block: 0; font-size: clamp(1rem, 3vw, 1.3rem); line-height: 1.3; }
.guide-emblem { width: 40px; height: 40px; flex: none; }
.guide-tabs { background: #c4a174; color: #362219; border-bottom: 1px solid #a77e51; }
.guide-tabs :deep(.q-tab--active) { background: #f4e1b9; color: #49281a; }
.guide-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  color: var(--dawn-paper-ink);
}
.guide-body :deep(.q-tab-panel) {
  color: var(--dawn-paper-ink);
  padding: 18px clamp(14px, 4vw, 32px);
  background:
    linear-gradient(90deg, #79533238, transparent 20px, transparent calc(100% - 16px), #7953322b),
    repeating-linear-gradient(0deg, #6b482014 0 1px, transparent 1px 26px),
    radial-gradient(ellipse at 48% 22%, #f9ebca, #e4c998);
}
.guide-intro { color: #5a3f2b; }
.guide-footer { color: #e6ceaa; background: #322016; border-top: 1px solid #896143; }
.step-icon { color: #744521; }
.step-num {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  color: #fff1d8;
  background: #744521;
}
.step-text { color: #483324; line-height: 1.6; }
.tip {
  color: var(--dawn-paper-ink);
  background: #f6e4b9;
  border: 1px solid #ab8254;
}
</style>

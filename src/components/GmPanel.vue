<template>
  <div class="q-gutter-y-sm">
    <!-- MAP -->
    <q-expansion-item group="gm-tools" default-opened dense icon="grid_on" label="แผนที่" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-select v-model="preset" :options="presetOptions" dense outlined dark emit-value map-options label="แผนที่สำเร็จรูป" />
        <div v-if="artworkSize" class="text-caption text-dim">
          ภาพ {{ artworkSize.width }} × {{ artworkSize.height }} px<br>
          {{ artworkSize.cols }} × {{ artworkSize.rows }} ช่อง · ช่องละ {{ artworkSize.cellPixels }} px
        </div>
        <q-btn unelevated no-caps color="primary" icon="map" label="เปิดแผนที่" class="full-width" :disable="!preset" @click="applyPreset(preset)" />
        <q-expansion-item dense icon="upload" label="อัปโหลดแผนที่ของคุณ">
          <div class="q-pa-sm q-gutter-y-sm">
            <div class="upload-hint text-caption">
              <div class="text-weight-bold q-mb-xs">ขนาดภาพที่แนะนำสำหรับ 24 × 14 ช่อง</div>
              <ul>
                <li><b>1,440 × 840 px</b> · ตั้งช่องละ <b>60 px</b> สำหรับเปิดเต็มจอ</li>
                <li>960 × 560 px · ตั้งช่องละ 40 px สำหรับไฟล์เล็กลง</li>
                <li>1,920 × 1,120 px · ตั้งช่องละ 80 px สำหรับซูมดูรายละเอียด</li>
                <li>ใช้ไฟล์ต้นฉบับความละเอียดสูง ภาพ 240 × 140 px จะเบลอเมื่อขยายเต็มจอ</li>
                <li>สำหรับขนาดกริดอื่น ให้คูณจำนวนคอลัมน์และแถวด้วยพิกเซลต่อช่อง ตารางรองรับ <b>6–{{ MAP_LIMITS.cols }} × 6–{{ MAP_LIMITS.rows }} ช่อง</b></li>
                <li>PNG, JPG หรือ WebP ไฟล์ไม่เกิน {{ UPLOAD_LIMITS.maxFileBytes / 1048576 }} MB</li>
              </ul>
            </div>
            <q-file v-model="upload.file" dense outlined dark clearable accept="image/png,image/jpeg,image/webp"
              :max-file-size="UPLOAD_LIMITS.maxFileBytes" label="เลือกไฟล์ภาพ" @rejected="onUploadRejected" @update:model-value="onUploadPicked">
              <template #prepend><q-icon name="upload" /></template>
            </q-file>
            <template v-if="upload.width">
              <q-input v-model.number="upload.cellPixels" dense outlined dark type="number"
                :min="UPLOAD_LIMITS.minCellPixels" :max="UPLOAD_LIMITS.maxCellPixels" label="ขนาดช่อง (px ของภาพ ต่อ 1 ช่อง)"
                hint="เช่น ภาพ 1,440 × 840 px ให้ใส่ 60 เพื่อได้ 24 × 14 ช่อง" />
              <div class="text-caption" :class="uploadSize ? 'text-dim' : 'text-negative'">
                ภาพ {{ upload.width }} × {{ upload.height }} px →
                <template v-if="uploadSize">
                  <b>{{ uploadSize.cols }} × {{ uploadSize.rows }} ช่อง</b>
                  <span v-if="!uploadFitsExactly"> · หารไม่ลงตัว ภาพจะถูกยืดเล็กน้อยให้เต็มช่อง</span>
                </template>
                <template v-else>ได้ตารางนอกช่วง 6–{{ MAP_LIMITS.cols }} × 6–{{ MAP_LIMITS.rows }} ช่อง ลองเปลี่ยนขนาดช่อง</template>
              </div>
            </template>
            <q-btn unelevated no-caps color="primary" icon="upload" label="ใช้ภาพนี้เป็นแผนที่" class="full-width"
              :disable="!uploadSize" :loading="upload.busy" @click="confirmUpload" />
          </div>
        </q-expansion-item>
        <q-expansion-item dense icon="crop" :label="mapSettingsLabel">
          <div class="q-pa-sm q-gutter-y-sm">
            <q-select v-model="mapTheme" :options="themeOptions" dense outlined dark emit-value map-options label="ธีม"
              @update:model-value="room.map.ready !== false && emit('act', 'map:set', { theme: $event })" />
            <div class="row q-col-gutter-xs">
              <q-input v-model.number="mapSize.cols" class="col" dense outlined dark type="number" min="6" :max="mapLimits.cols" label="กว้าง (ช่อง)" />
              <q-input v-model.number="mapSize.rows" class="col" dense outlined dark type="number" min="6" :max="mapLimits.rows" label="สูง (ช่อง)" />
            </div>
            <q-btn v-if="room.map.artwork" flat dense no-caps color="primary" icon="my_location" label="ลากกรอบบนแผนที่"
              :disable="!validMapSize" @click="emit('choose-play-area', { ...mapSize })" />
            <q-btn v-else flat dense no-caps color="primary" icon="check" :label="room.map.ready === false ? 'เปิดแผนที่ตาราง' : 'ใช้ขนาดนี้'"
              :disable="!validMapSize" @click="applyMapSize" />
          </div>
        </q-expansion-item>
        <q-expansion-item v-if="room.map.ready !== false" dense icon="visibility" label="หมอก แสง และการเคลื่อนที่">
          <div class="q-pa-sm q-gutter-y-sm">
            <q-toggle :model-value="room.fog?.enabled ?? false" dense checked-icon="cloud" unchecked-icon="cloud_off" label="หมอกบังทัศนวิสัย (Fog of War)" @update:model-value="$emit('act', 'fog:set', { enabled: $event })" />
            <template v-if="room.fog?.enabled">
              <div class="text-caption text-dim">ใช้แปรงในเมนูเครื่องมือแผนที่ที่ขอบขวาเพื่อเปิด/ปิดหมอก · ศัตรูในหมอกผู้เล่นจะมองไม่เห็น</div>
              <div class="row q-col-gutter-xs">
                <div class="col"><q-btn outline dense no-caps color="primary" icon="cloud" label="ปิดทั้งแผนที่" class="full-width" @click="$emit('act', 'fog:reset', { revealed: false })" /></div>
                <div class="col"><q-btn outline dense no-caps color="primary" icon="wb_sunny" label="เปิดทั้งแผนที่" class="full-width" @click="$emit('act', 'fog:reset', { revealed: true })" /></div>
              </div>
            </template>

            <div class="dawn-divider" />
            <q-toggle :model-value="lighting.enabled" dense checked-icon="flashlight_on" unchecked-icon="bedtime" label="ระบบแสงและการมองเห็น (Dynamic lighting)" @update:model-value="$emit('act', 'lighting:set', { enabled: $event })" />
            <div class="text-caption text-dim">
              วาดกำแพงและประตูจากเมนูเครื่องมือแผนที่ที่ขอบขวา · ผู้เล่นเห็นเฉพาะสิ่งที่โทเคนของปาร์ตี้มองเห็น · กำแพงกันผู้เล่นเดินทะลุเสมอ
              <span v-if="room.walls?.length">({{ room.walls.length }} เส้น)</span>
            </div>
            <template v-if="lighting.enabled">
              <q-btn-toggle
                :model-value="lighting.ambient" spread dense no-caps unelevated toggle-color="primary" color="dark"
                :options="[{ label: 'สว่าง', icon: 'wb_sunny', value: 'light' }, { label: 'มืด (ต้องมีแสง)', icon: 'bedtime', value: 'dark' }]"
                @update:model-value="$emit('act', 'lighting:set', { ambient: $event })"
              />
              <q-toggle :model-value="lighting.shared" dense checked-icon="groups" unchecked-icon="person" label="ปาร์ตี้แชร์การมองเห็นกัน" @update:model-value="$emit('act', 'lighting:set', { shared: $event })" />
              <div v-if="lighting.ambient === 'dark'" class="text-caption text-dim">ในความมืด ตั้งแสง/การมองเห็นในที่มืดให้โทเคนที่แท็บ "การกระทำ" → ตั้งค่าโทเคน (GM)</div>
            </template>
            <q-btn
              v-if="room.walls?.length" outline dense no-caps color="negative" icon="layers_clear" label="ลบกำแพงทั้งหมด" class="full-width"
              @click="confirmClearWalls"
            />

            <div class="dawn-divider" />
            <div class="text-caption text-dim">ใช้แปรงภูมิประเทศ → ช่องห้ามเดิน เพื่อปิดช่อง เช่น แม่น้ำ แล้วเว้นช่องสะพานให้เดินข้ามได้</div>
            <div class="text-caption text-dim">ระบายพื้นที่เดินยากเพื่อใช้ระยะ 2 ช่องต่อก้าว หรือระบายที่กำบังเพื่อให้เป้าหมายหลังที่กำบังได้ +2 AC</div>
            <q-input
              v-model.number="npcSpeed" dense outlined dark type="number" min="1" max="30"
              label="ความเร็วของโทเคนที่ไม่มีตัวละคร (ช่อง/เทิร์น)" @change="$emit('act', 'settings:set', { speed: npcSpeed })"
            />
          </div>
        </q-expansion-item>
      </div>
    </q-expansion-item>

    <!-- SCENE -->
    <q-expansion-item group="gm-tools" dense icon="theaters" label="ฉาก & เล่าเรื่อง" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-select v-model="scene.islandId" :options="islandOptions" dense outlined dark emit-value map-options clearable label="ดินแดน" @update:model-value="onIsland" />
        <q-input v-model="scene.title" dense outlined dark label="ชื่อฉาก" maxlength="80" />
        <q-input v-model="scene.text" type="textarea" autogrow dense outlined dark label="บรรยายฉาก" maxlength="3000" />
        <q-btn unelevated color="purple-8" icon="campaign" label="ประกาศฉาก" no-caps class="full-width" @click="$emit('act', 'scene:set', { ...scene, theme: mapTheme })" />
        <q-separator />
        <div class="text-subtitle2">เป้าหมายฉาก</div>
        <q-input v-model="objective.title" dense outlined dark label="สิ่งที่ผู้เล่นต้องทำ" maxlength="120" />
        <q-input v-model.number="objective.total" dense outlined dark type="number" min="1" max="999" label="จำนวนที่ต้องทำ" />
        <q-btn outline color="primary" label="บันทึกเป้าหมาย" no-caps class="full-width"
          :disable="!objective.title.trim() || !Number.isInteger(objective.total) || objective.total < 1 || objective.total > 999"
          @click="$emit('act', 'scene:objective:set', { ...objective })" />
        <div v-if="activeObjective" class="row items-center justify-between no-wrap">
          <q-btn flat dense icon="remove" aria-label="ลดความคืบหน้า" :disable="activeObjective.progress === 0"
            @click="$emit('act', 'scene:objective:step', { delta: -1 })" />
          <span class="text-weight-medium">{{ activeObjective.progress }} / {{ activeObjective.total }}</span>
          <q-btn flat dense icon="add" aria-label="เพิ่มความคืบหน้า" :disable="activeObjective.progress === activeObjective.total"
            @click="$emit('act', 'scene:objective:step', { delta: 1 })" />
          <q-btn flat dense no-caps label="ล้างเป้าหมาย" @click="$emit('act', 'scene:objective:set', { title: '' })" />
        </div>
        <q-separator />
        <div class="text-subtitle2">จุดโต้ตอบบนแผนที่</div>
        <q-input v-model="pointTitle" dense outlined dark label="ชื่อจุดโต้ตอบ" placeholder="เช่น ช่วยชาวบ้าน" maxlength="80" />
        <q-select v-if="doorOptions.length" v-model="pointDoor" :options="doorOptions" emit-value map-options clearable
          dense outlined dark label="เชื่อมกับประตู (ไม่บังคับ)" />
        <q-btn outline color="primary" label="เลือกช่องวางจุด" no-caps class="full-width"
          :disable="room.map.ready === false || !pointTitle.trim()" @click="emit('place-point', { title: pointTitle, doorId: pointDoor })" />
        <div v-for="point in room.scene.points" :key="point.id" class="row items-center no-wrap">
          <span class="col">{{ point.title }}<span v-if="point.done" class="text-positive"> · สำเร็จ</span></span>
          <q-btn flat dense round icon="close" :aria-label="`เอาจุด ${point.title} ออกจากแผนที่`"
            @click="emit('act', 'scene:point:remove', { id: point.id })" />
        </div>
        <q-separator />
        <q-input v-model="narration" dense outlined dark label="บรรยายสั้น (Enter เพื่อส่ง)" maxlength="2000" @keyup.enter="narrate" />
        <q-btn flat dense no-caps icon="lightbulb" label="สุ่มไอเดียจากความขัดแย้งของดินแดน" class="full-width" @click="suggest" />
      </div>
    </q-expansion-item>

    <!-- SPAWN -->
    <q-expansion-item group="gm-tools" dense icon="pest_control" label="เรียกศัตรู / NPC" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-btn-toggle v-model="spawnKind" spread dense no-caps unelevated toggle-color="primary" color="dark"
          :options="[{ label: 'มอนสเตอร์', value: 'monster' }, { label: 'NPC จากนิยาย', value: 'npc' }, { label: 'กำหนดเอง', value: 'custom' }]" />

        <q-select v-if="spawnKind === 'monster'" v-model="monsterId" :options="monsterOptions" dense outlined dark emit-value map-options label="มอนสเตอร์" />
        <q-select v-if="spawnKind === 'npc'" v-model="npcId" :options="npcOptions" dense outlined dark emit-value map-options use-input label="ตัวละคร" @filter="filterNpc" />
        <div v-if="spawnKind === 'custom'" class="row q-col-gutter-xs">
          <q-input v-model="custom.name" class="col-12" dense outlined dark label="ชื่อ" maxlength="40" />
          <q-input v-model.number="custom.hp" class="col-3" dense outlined dark type="number" label="HP" />
          <q-input v-model.number="custom.ac" class="col-3" dense outlined dark type="number" label="AC" />
          <q-input v-model.number="custom.atk" class="col-3" dense outlined dark type="number" label="โจมตี+" />
          <q-input v-model="custom.dmg" class="col-3" dense outlined dark label="ดาเมจ" />
        </div>

        <div v-if="preview" class="text-caption text-dim">
          Rank {{ preview.rank }} · HP {{ preview.hp }} · AC {{ preview.ac }} · โจมตี {{ fmtMod(preview.atk) }} · {{ preview.dmg }}
          <span v-if="preview.note"><br>{{ preview.note }}</span>
        </div>

        <div class="row q-col-gutter-xs items-center">
          <q-input v-model.number="count" class="col-3" dense outlined dark type="number" min="1" max="10" label="จำนวน" />
          <q-select v-model="size" class="col-4" dense outlined dark emit-value map-options :options="sizeOptions" label="ขนาด" />
          <q-toggle v-model="hidden" class="col" dense checked-icon="visibility_off" unchecked-icon="visibility" label="ซ่อน" />
        </div>
        <q-btn unelevated color="deep-orange-9" icon="add_location" label="วางบนแผนที่" no-caps class="full-width" :disable="!preview" @click="spawn" />
      </div>
    </q-expansion-item>

    <!-- ENCOUNTERS -->
    <q-expansion-item group="gm-tools" dense icon="groups_3" label="การเผชิญหน้าที่บันทึกไว้" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <div class="row q-col-gutter-xs items-center">
          <q-input v-model="encounterName" class="col" dense outlined dark maxlength="60" label="ชื่อชุด เช่น ซุ่มโจรท่าเรือ" />
          <div class="col-auto">
            <q-btn dense unelevated color="primary" icon="bookmark_add" @click="saveEncounter"><q-tooltip>บันทึกมอนสเตอร์/NPC ทั้งหมดบนแผนที่เป็นชุด</q-tooltip></q-btn>
          </div>
        </div>
        <q-list v-if="room.encounters?.length" dense bordered separator class="rounded-borders">
          <q-item v-for="e in room.encounters" :key="e.id">
            <q-item-section>
              <q-item-label>{{ e.name }}</q-item-label>
              <q-item-label caption>{{ e.members.length }} ตัว · {{ e.members.map(m => m.name).slice(0, 4).join(', ') }}{{ e.members.length > 4 ? '…' : '' }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="row no-wrap">
                <q-btn flat dense round size="sm" icon="add_location" color="deep-orange-4" @click="$emit('act', 'encounter:spawn', { id: e.id, x: 1, y: 1 })"><q-tooltip>วางชุดนี้บนแผนที่</q-tooltip></q-btn>
                <q-btn flat dense round size="sm" icon="delete" color="negative" @click="$emit('act', 'encounter:delete', { id: e.id })" />
              </div>
            </q-item-section>
          </q-item>
        </q-list>
        <div v-else class="text-caption text-dim">วางศัตรูบนแผนที่ จัดตำแหน่ง แล้วกดบันทึกเพื่อใช้ซ้ำในภายหลัง</div>
        <q-btn outline dense color="primary" icon="visibility" label="เปิดเผยโทเคนที่ซ่อนทั้งหมด" no-caps class="full-width" :disable="!hiddenCount" @click="$emit('act', 'token:reveal', {})" />
      </div>
    </q-expansion-item>

    <!-- PARTY MGMT -->
    <q-expansion-item group="gm-tools" dense icon="military_tech" label="พัก / ค่าประสบการณ์" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <div class="row q-col-gutter-xs">
          <div class="col"><q-btn unelevated dense color="teal-8" icon="coffee" label="พักสั้น" no-caps class="full-width" @click="$emit('act', 'rest', { type: 'short' })" /></div>
          <div class="col"><q-btn unelevated dense color="teal-9" icon="bedtime" label="พักยาว" no-caps class="full-width" @click="$emit('act', 'rest', { type: 'long' })" /></div>
        </div>
        <q-btn unelevated dense color="amber-9" icon="star" no-caps class="full-width" :disable="!room.pendingXp" :label="`แจก XP จากศัตรูที่ล้ม (${room.pendingXp})`" @click="$emit('act', 'xp:award', {})" />
        <div class="row q-col-gutter-xs items-center">
          <q-input v-model.number="xpAmount" class="col" dense outlined dark type="number" label="XP เพิ่ม (หารเท่ากัน)" />
          <div class="col-auto"><q-btn dense unelevated color="amber-9" icon="add" @click="$emit('act', 'xp:award', { amount: xpAmount })" /></div>
        </div>
      </div>
    </q-expansion-item>

    <!-- GM NOTES / SECRET ROLL -->
    <q-expansion-item group="gm-tools" dense icon="lock" label="บันทึกลับ & ทอยลับ" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <q-input v-model="gmNotes" type="textarea" autogrow dense outlined dark maxlength="5000" label="บันทึกของ GM (ผู้เล่นไม่เห็น บันทึกไปกับเซฟ)" />
        <q-btn outline dense color="primary" icon="save" label="บันทึกโน้ต" no-caps class="full-width" :disable="gmNotes === (room.gmNotes ?? '')" @click="$emit('act', 'gm:notes', { text: gmNotes })" />
        <div class="row q-col-gutter-xs items-center">
          <q-input v-model="secretExpr" class="col" dense outlined dark label="ทอยลับ เช่น 1d20+5" @keyup.enter="secretRoll" />
          <q-input v-model="secretLabel" class="col" dense outlined dark maxlength="60" label="เพื่อ (ไม่บังคับ)" @keyup.enter="secretRoll" />
          <div class="col-auto"><q-btn dense unelevated color="purple-8" icon="casino" :disable="!isValidDice(secretExpr)" @click="secretRoll" /></div>
        </div>
      </div>
    </q-expansion-item>

    <!-- ROOM -->
    <q-expansion-item group="gm-tools" dense icon="save" label="ห้อง & เซฟแคมเปญ" header-class="text-primary" class="dawn-panel">
      <div class="q-pa-sm q-gutter-y-sm">
        <div class="row q-col-gutter-xs">
          <div class="col"><q-btn outline dense color="primary" icon="download" label="เซฟลงไฟล์" no-caps class="full-width" @click="$emit('export', { includePrivateLog })" /></div>
          <div class="col"><q-btn outline dense color="primary" icon="upload" label="โหลดไฟล์" no-caps class="full-width" @click="fileRef.click()" /></div>
        </div>
        <q-checkbox v-model="includePrivateLog" dense checked-icon="check_token" unchecked-icon="empty_token" label="รวมแชทกระซิบ/ทอยลับในไฟล์" class="text-caption" />
        <input ref="fileRef" type="file" accept=".json,application/json" hidden @change="onFile">

        <template v-if="session.hosting">
          <div class="dawn-divider" />
          <div class="text-subtitle2">ช่องเซฟในเครื่องนี้</div>
          <div class="row q-col-gutter-xs items-center">
            <q-input v-model="slotName" class="col" dense outlined dark maxlength="60" label="ชื่อช่องเซฟ" @keyup.enter="saveSlot" />
            <div class="col-auto"><q-btn dense unelevated color="primary" icon="save" :disable="!slotName.trim()" :loading="slotBusy" @click="saveSlot" /></div>
          </div>
          <q-list v-if="slots.length" dense bordered separator class="rounded-borders">
            <q-item v-for="s in slots" :key="s.file">
              <q-item-section>
                <q-item-label>{{ s.name }}</q-item-label>
                <q-item-label caption>
                  <template v-if="s.corrupt">ไฟล์เสีย</template>
                  <template v-else>{{ s.characters }} ตัวละคร · {{ s.tokens }} โทเคน · {{ s.savedAt ? new Date(s.savedAt).toLocaleString('th-TH') : '' }}</template>
                </q-item-label>
              </q-item-section>
              <q-item-section side>
                <div class="row no-wrap">
                  <q-btn v-if="!s.corrupt" flat dense round size="sm" icon="restore" color="primary" @click="loadSlot(s)"><q-tooltip>โหลดช่องนี้</q-tooltip></q-btn>
                  <q-btn flat dense round size="sm" icon="delete" color="negative" @click="deleteSlot(s)" />
                </div>
              </q-item-section>
            </q-item>
          </q-list>
        </template>

        <OnlineLinkCard />
        <q-list dense bordered class="rounded-borders">
          <q-item-label header class="q-py-xs">ผู้เล่น</q-item-label>
          <q-item v-for="p in players" :key="p.id">
            <q-item-section avatar><q-icon :name="p.connected ? 'circle' : 'radio_button_unchecked'" :color="p.connected ? 'positive' : 'grey'" size="12px" /></q-item-section>
            <q-item-section>{{ p.name }} <span v-if="p.id === room.gmId" class="text-primary">(GM)</span></q-item-section>
            <q-item-section v-if="p.id !== room.gmId" side>
              <div class="row no-wrap">
                <q-btn flat dense size="sm" icon="workspace_premium" @click="$emit('act', 'gm:transfer', { playerId: p.id })"><q-tooltip>มอบสิทธิ์ GM</q-tooltip></q-btn>
                <q-btn flat dense size="sm" icon="person_remove" color="negative" @click="kick(p)"><q-tooltip>เชิญออกจากห้อง</q-tooltip></q-btn>
              </div>
            </q-item-section>
          </q-item>
        </q-list>
      </div>
    </q-expansion-item>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { ARTWORK_SIZE, TERRAIN_PRESETS, MAP_LIMITS, UPLOAD_LIMITS, customArtworkSize, mapGridLimits } from '@/game/terrain.js'
import { encodeMapImage, readImageSize } from '@/game/mapUpload.js'
import { useDataStore } from '@/stores/data.js'
import { useSessionStore } from '@/stores/session.js'
import { splitName } from '@/game/sheet.js'
import { MONSTER_RANKS, MAP_THEMES, ISLAND_THEME, monsterStats, npcRank, fmtMod } from '@/game/rules.js'
import { isValidDice } from '@/game/dice.js'
import OnlineLinkCard from '@/components/OnlineLinkCard.vue'

const props = defineProps({ room: { type: Object, required: true } })
const emit = defineEmits(['act', 'choose-play-area', 'place-point', 'export', 'import'])
const $q = useQuasar()
const data = useDataStore()
const session = useSessionStore()

const sizeOptions = [1, 2, 3, 4].map(n => ({ label: `${n}×${n}`, value: n }))
const size = ref(1)
const encounterName = ref('')
const gmNotes = ref(props.room.gmNotes ?? '')
watch(() => props.room.gmNotes, v => { gmNotes.value = v ?? '' })
const secretExpr = ref('1d20')
const secretLabel = ref('')
const npcSpeed = ref(props.room.settings?.speed ?? 6)
watch(() => props.room.settings?.speed, v => { if (v) npcSpeed.value = v })
const includePrivateLog = ref(false)
const slotName = ref(props.room.name ?? '')
const slots = ref([])
const slotBusy = ref(false)
const hiddenCount = computed(() => Object.values(props.room.tokens).filter(t => t.hidden).length)
const lighting = computed(() => props.room.settings?.lighting ?? { enabled: false, ambient: 'light', shared: true })

function confirmClearWalls () {
  $q.dialog({ title: 'ลบกำแพงทั้งหมด', message: `ลบกำแพงและประตูทั้ง ${props.room.walls.length} เส้น?`, cancel: true, dark: true })
    .onOk(() => emit('act', 'wall:clear'))
}

const spawnKind = ref('monster')
const monsterId = ref(data.monsters[0]?.id ?? null)
const npcId = ref(null)
const custom = reactive({ name: 'โจรสลัด', hp: 20, ac: 13, atk: 4, dmg: '1d8+2' })
const count = ref(1)
const hidden = ref(false)
const npcFilter = ref('')
const narration = ref('')
const xpAmount = ref(100)
const fileRef = ref(null)
const scene = reactive({ title: props.room.scene.title, text: props.room.scene.text, islandId: props.room.scene.islandId })
const activeObjective = computed(() => props.room.scene.objective)
const pointTitle = ref('')
const pointDoor = ref(null)
const doorOptions = computed(() => props.room.walls.filter(w => w.door).map(w => ({
  label: `ประตู (${w.x1}, ${w.y1}) – (${w.x2}, ${w.y2})`, value: w.id
})))
const objective = reactive({ title: '', total: 1 })
watch([() => activeObjective.value?.title, () => activeObjective.value?.total], ([title, total]) => {
  Object.assign(objective, { title: title ?? '', total: total ?? 1 })
}, { immediate: true })
const mapTheme = ref(props.room.map.theme)
const mapSize = reactive({ cols: props.room.map.cols, rows: props.room.map.rows })
const mapLimits = computed(() => mapGridLimits({ ...props.room.map, areaLocked: Boolean(props.room.map.artwork) }))
const mapSettingsLabel = computed(() => {
  if (props.room.map.artwork) return 'กำหนดเขตเล่น (ไม่บังคับ)'
  return props.room.map.ready === false ? 'สร้างแผนที่ตารางเปล่า' : 'ธีมและขนาดตาราง'
})
const validMapSize = computed(() => Number.isInteger(mapSize.cols) && Number.isInteger(mapSize.rows) &&
  mapSize.cols >= 6 && mapSize.cols <= mapLimits.value.cols && mapSize.rows >= 6 && mapSize.rows <= mapLimits.value.rows)

function applyMapSize () {
  emit('act', 'map:set', { ...mapSize, theme: mapTheme.value, ready: true })
}
const preset = ref(Object.hasOwn(TERRAIN_PRESETS, props.room.map.artwork ?? '') ? props.room.map.artwork : null)
const artworkSize = computed(() => ARTWORK_SIZE[preset.value])
const presetOptions = Object.entries(TERRAIN_PRESETS).map(([value, label]) => ({ value, label }))
function applyPreset (selected) {
  const apply = () => emit('act', 'terrain:preset', { preset: selected })
  if (!props.room.map.artwork && !Object.keys(props.room.map.terrain ?? {}).length) return apply()
  $q.dialog({
    title: 'ใช้แผนที่สำเร็จรูป?',
    message: 'ภาพแผนที่และภูมิประเทศที่วาดไว้จะถูกแทนที่',
    cancel: true
  }).onOk(apply)
}
const upload = reactive({ file: null, width: 0, height: 0, cellPixels: UPLOAD_LIMITS.defaultCellPixels, busy: false })
const uploadSize = computed(() => upload.width ? customArtworkSize(upload.width, upload.height, upload.cellPixels) : null)
const uploadFitsExactly = computed(() => upload.width % upload.cellPixels === 0 && upload.height % upload.cellPixels === 0)
function onUploadRejected () {
  $q.notify({ type: 'negative', message: `ใช้ได้เฉพาะ PNG, JPG, WebP ไม่เกิน ${UPLOAD_LIMITS.maxFileBytes / 1048576} MB` })
}
async function onUploadPicked (file) {
  upload.width = upload.height = 0
  if (!file) return
  try {
    const { width, height } = await readImageSize(file)
    upload.width = width
    upload.height = height
    // keep 10 px per cell unless the image is too big for the grid limits
    upload.cellPixels = Math.max(UPLOAD_LIMITS.defaultCellPixels, Math.ceil(Math.max(width / MAP_LIMITS.cols, height / MAP_LIMITS.rows)))
  } catch {
    upload.file = null
    $q.notify({ type: 'negative', message: 'เปิดไฟล์ภาพนี้ไม่ได้' })
  }
}
function confirmUpload () {
  if (!props.room.map.artwork && !Object.keys(props.room.map.terrain ?? {}).length) return sendUpload()
  $q.dialog({ title: 'ใช้ภาพนี้เป็นแผนที่?', message: 'ภาพแผนที่และภูมิประเทศที่วาดไว้จะถูกแทนที่', cancel: true, dark: true }).onOk(sendUpload)
}
async function sendUpload () {
  upload.busy = true
  try {
    const image = await encodeMapImage(upload.file)
    await session.act('map:upload', { ...image, width: upload.width, height: upload.height, cellPixels: upload.cellPixels })
    preset.value = null
    upload.file = null
    upload.width = upload.height = 0
    $q.notify({ type: 'positive', message: 'อัปโหลดแผนที่แล้ว' })
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  } finally {
    upload.busy = false
  }
}
function syncMapSize () {
  const { cols, rows } = props.room.map
  Object.assign(mapSize, { cols, rows })
}
watch([() => props.room.map.cols, () => props.room.map.rows], syncMapSize)
watch(() => props.room.map.theme, theme => { mapTheme.value = theme })

const monsterOptions = computed(() => data.monstersByRank.map(m => ({ label: `${splitName(m.name).th} · ${m.rank}`, value: m.id })))
const npcOptions = computed(() => data.characters
  .filter(c => !npcFilter.value || c.name.toLowerCase().includes(npcFilter.value))
  .map(c => ({ label: `${splitName(c.name).th} · ${c.role}`, value: c.id })))
const islandOptions = computed(() => data.islands.map(i => ({ label: splitName(i.name).th, value: i.id })))
const themeOptions = Object.entries(MAP_THEMES).map(([value, t]) => ({ label: t.th, value }))
const players = computed(() => Object.values(props.room.players))

function filterNpc (val, update) { update(() => { npcFilter.value = val.toLowerCase() }) }

const preview = computed(() => {
  if (spawnKind.value === 'monster') {
    const m = data.monsterById[monsterId.value]
    if (!m) return null
    const s = monsterStats(m)
    return { name: splitName(m.name).th, refId: m.id, kind: 'monster', ...s, note: m.abilities }
  }
  if (spawnKind.value === 'npc') {
    const c = data.characterById[npcId.value]
    if (!c) return null
    const rank = npcRank(c.role)
    return { name: splitName(c.name).th, refId: c.id, kind: 'npc', rank, ...MONSTER_RANKS[rank], note: c.abilities }
  }
  if (!custom.name || !isValidDice(custom.dmg)) return null
  return { name: custom.name, kind: 'monster', rank: 1, hp: custom.hp, ac: custom.ac, atk: custom.atk, dmg: custom.dmg, xp: Math.round(custom.hp * 5) }
})

function spawn () {
  const p = preview.value
  emit('act', 'token:spawn', {
    kind: p.kind, name: p.name, refId: p.refId, rank: p.rank, hp: p.hp, ac: p.ac, atk: p.atk, dmg: p.dmg, xp: p.xp,
    count: count.value, hidden: hidden.value, size: size.value, x: 1, y: 1
  })
}

function saveEncounter () {
  emit('act', 'encounter:save', { name: encounterName.value })
  encounterName.value = ''
}

function secretRoll () {
  if (!isValidDice(secretExpr.value)) return
  emit('act', 'roll', { expr: secretExpr.value, label: secretLabel.value, secret: true })
}

function kick (p) {
  $q.dialog({ title: 'เชิญออกจากห้อง', message: `เชิญ ${p.name} ออก? (เข้าห้องใหม่ไม่ได้จนกว่าจะเปิดห้องใหม่)`, cancel: true, dark: true })
    .onOk(() => emit('act', 'player:kick', { playerId: p.id }))
}

// ---- host save slots (Electron) ----
async function slotTask (fn, okMessage) {
  slotBusy.value = true
  try {
    await fn()
    if (okMessage) $q.notify({ type: 'positive', message: okMessage })
    slots.value = await session.listSlots()
  } catch (err) {
    $q.notify({ type: 'negative', message: err.message })
  } finally {
    slotBusy.value = false
  }
}

function saveSlot () {
  const name = slotName.value.trim()
  if (!name) return
  void slotTask(() => session.saveSlot(name), `บันทึกช่อง "${name}" แล้ว`)
}

function loadSlot (s) {
  $q.dialog({ title: 'โหลดช่องเซฟ', message: `โหลด "${s.name}"? ตัวละครและแผนที่ปัจจุบันจะถูกแทนที่ (ถ้าอยากเก็บเกมตอนนี้ไว้ ให้บันทึกเป็นช่องใหม่ก่อน)`, cancel: true, dark: true })
    .onOk(() => slotTask(() => session.loadSlot(s.file), `โหลด "${s.name}" แล้ว`))
}

function deleteSlot (s) {
  $q.dialog({ title: 'ลบช่องเซฟ', message: `ลบ "${s.name}" ถาวร?`, cancel: true, dark: true })
    .onOk(() => slotTask(() => session.deleteSlot(s.file), 'ลบแล้ว'))
}

onMounted(async () => {
  if (!session.hosting) return
  try {
    slots.value = await session.listSlots()
  } catch {
    slots.value = []
  }
})

function onIsland (id) {
  const isl = data.islandById[id]
  if (!isl) return
  mapTheme.value = ISLAND_THEME[id] ?? mapTheme.value
  if (!scene.title || scene.title === 'บทนำ') scene.title = splitName(isl.name).th
  if (!scene.text) scene.text = isl.theme
}

function narrate () {
  if (!narration.value.trim()) return
  emit('act', 'narrate', { text: narration.value })
  narration.value = ''
}

function suggest () {
  const isl = data.islandById[scene.islandId] ?? data.islands[Math.floor(Math.random() * data.islands.length)]
  const fac = data.factions[Math.floor(Math.random() * data.factions.length)]
  const mon = data.monsters[Math.floor(Math.random() * data.monsters.length)]
  narration.value = `ที่ ${splitName(isl.name).th}: ${isl.conflict} — มีข่าวลือว่า ${splitName(fac.name).th} กำลังเคลื่อนไหว และพบร่องรอยของ ${splitName(mon.name).th} ใกล้ ๆ`
}

async function onFile (e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    emit('import', JSON.parse(await file.text()))
  } catch {
    emit('import', null)
  }
}
</script>

<style scoped>
.upload-hint { padding: 6px 8px; border: 1px solid rgba(200, 137, 43, .35); border-radius: 6px; background: rgba(200, 137, 43, .08); }
.upload-hint ul { margin: 0; padding-left: 16px; }
.upload-hint li { margin-bottom: 2px; }
</style>

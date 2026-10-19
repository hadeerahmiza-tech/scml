<script setup>
definePageMeta({ layout: 'kiosk' })
const cfg = useRuntimeConfig().public
const { t: tt } = useLang()
const { data: publicSettings } = await usePublicSettings()
const { data: rooms } = await useFetch('/api/staff/classrooms')
const { data: devices, refresh: refreshDevices } = await useFetch('/api/kiosk/devices')
const { data: staffWithCards } = await useFetch('/api/staff/cards')
const room = ref('')
const { data: board, refresh } = await useFetch('/api/staff/board', {
  query: computed(() => ({ classroomId: room.value || undefined })),
})

const selected = ref(null)
const temp = ref('')
const busy = ref(false)
const toast = ref(null)
const pickup = ref('')
const simUid = ref('')
const simTemp = ref('36.6')
const lastCheckId = ref(null)   // set when a staff card's scan comes back needing a temperature
watch(simUid, () => { lastCheckId.value = null })

// The Arduino reader writes straight to the database — nobody here has to click anything for
// a tap to register. Several children can tap in quick succession (each is its own request,
// so they never queue behind one another); poll so the board catches up within a few seconds
// without staff having to refresh the page by hand.
let pollTimer = null
onMounted(() => {
  pollTimer = setInterval(() => { refresh(); refreshDevices() }, 4000)
})
onUnmounted(() => { if (pollTimer) clearInterval(pollTimer) })
const greeting = ref(null)   // { name, text, celsius, isFever } — shown big, then fades

function showGreeting(res) {
  if (res?.greeting) {
    const name = res.child?.display_name || res.staff?.nickname || ''
    greeting.value = { name, text: res.greeting, celsius: res.celsius, isFever: false }
    setTimeout(() => { if (greeting.value?.text === res.greeting) greeting.value = null }, 6000)
  } else if (res?.is_fever) {
    const name = res.child?.display_name || res.staff?.nickname || ''
    greeting.value = { name, text: null, celsius: res.celsius, isFever: true }
    setTimeout(() => { greeting.value = null }, 6000)
  }
}

const online = computed(() => (devices.value || []).some(d => d.online))
// With no device registered at all, this is a manual-only centre: say that plainly
// rather than reporting a reader as "offline".
const noDevice = computed(() => (devices.value || []).length === 0)
const counts = computed(() => {
  const b = board.value || []
  return {
    in: b.filter(c => c.state === 'IN').length,
    need: b.filter(c => c.state === 'NEED_TEMP').length,
    out: b.filter(c => c.state === 'OUT').length,
    notIn: b.filter(c => c.state === 'NOT_IN').length,
  }
})
// With every classroom on screen at once the flat grid reads as one long wall of cards,
// so group it under a heading per class. A specific classroom stays a plain grid —
// a single header above it would say nothing the filter has not already said.
const groups = computed(() => {
  const byRoom = new Map()
  for (const c of board.value || []) {
    const key = c.classroom_id ?? 'none'
    if (!byRoom.has(key)) byRoom.set(key, { key, name: c.classroom || null, children: [] })
    byRoom.get(key).children.push(c)
  }
  const all = [...byRoom.values()]
  for (const g of all) g.children.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  // Children with no classroom yet come last, under their own heading.
  return [
    ...all.filter(g => g.key !== 'none').sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    ...all.filter(g => g.key === 'none'),
  ]
})
const grouped = computed(() => room.value === '')
const sections = computed(() => grouped.value
  ? groups.value
  : [{ key: 'all', name: null, children: board.value || [] }])

const stateChip = {
  NOT_IN: 'sc-chip-neutral', NEED_TEMP: 'sc-chip-warning', IN: 'sc-chip-success',
  OUT: 'sc-chip-info', ABSENT: 'sc-chip-neutral',
}
const stateWord = computed(() => ({ NOT_IN: tt('attendance.notIn'), NEED_TEMP: tt('attendance.needTemp'), IN: tt('attendance.in'), OUT: tt('attendance.out'), ABSENT: tt('attendance.absent') }))

function say(msg, tone = 'ok') { toast.value = { msg, tone }; setTimeout(() => (toast.value = null), 4000) }

function openChild(c) {
  selected.value = c
  temp.value = c.temperature ? String(c.temperature) : ''
  pickup.value = ''
}

async function checkIn() {
  busy.value = true
  try {
    const r = await $fetch('/api/staff/checkin', { method: 'POST', body: { childId: selected.value.id, celsius: temp.value || null } })
    say(r.temperature?.is_fever
      ? `FEVER — ${selected.value.nickname} recorded ${r.temperature.celsius} °C. Contact the parent.`
      : `${selected.value.nickname} checked in.`, r.temperature?.is_fever ? 'fever' : 'ok')
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || 'Could not check in.', 'err') }
  finally { busy.value = false }
}
async function addTemp() {
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: selected.value.attendance_id, celsius: temp.value } })
    showGreeting({ ...r, child: selected.value })
    say(r.is_fever ? `FEVER — ${r.celsius} °C recorded.` : `Temperature ${r.celsius} °C recorded.`, r.is_fever ? 'fever' : 'ok')
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || 'Could not save.', 'err') }
  finally { busy.value = false }
}
async function checkOut() {
  if (!pickup.value) return say('Record who is collecting the child.', 'err')
  busy.value = true
  try {
    await $fetch('/api/staff/checkout', { method: 'POST', body: { childId: selected.value.id, pickedUpBy: pickup.value } })
    say(`${selected.value.nickname} checked out with ${pickup.value}.`)
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || 'Could not check out.', 'err') }
  finally { busy.value = false }
}
async function markAbsent(reason) {
  busy.value = true
  try {
    await $fetch('/api/staff/absent', { method: 'POST', body: { childId: selected.value.id, reason } })
    say(`${selected.value.nickname} marked absent (${reason}).`)
    selected.value = null; await refresh()
  } finally { busy.value = false }
}
async function simulate(action, body = {}) {
  try {
    if (action === 'temperature' && lastCheckId.value) body = { ...body, checkId: lastCheckId.value }
    const r = await $fetch('/api/kiosk/simulate', { method: 'POST', body: { action, ...body } })
    if (r.result === 'STAFF_NEED_TEMP') lastCheckId.value = r.checkId
    if (r.result === 'STAFF_CHECKED') lastCheckId.value = null
    say(`Simulated ${action}: ${r.result || 'ok'}`)
    showGreeting(r)
    await refresh(); await refreshDevices()
  } catch (e) { say(e?.data?.message || 'Simulator failed.', 'err') }
}
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="h-16 bg-white border-b border-sc-n200 flex items-center px-6 gap-4 shrink-0">
      <img src="/img/logo/sicomel-logo-transparent.png" class="h-9 w-auto" alt="Si Comel" />
      <div>
        <div class="font-brand text-xl text-sc-ink leading-tight">{{ tt('attendance.checkIn') }}</div>
        <div class="text-[11px] text-sc-n500 leading-tight">{{ publicSettings?.centre_name }}</div>
      </div>
      <select v-model="room" class="sc-input w-48 ml-4">
        <option value="">{{ tt('common.allClassrooms') }}</option>
        <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
      </select>
      <div class="ml-auto flex items-center gap-3 text-[13px]">
        <span v-if="noDevice" class="sc-chip-neutral">○ Manual check-in</span>
        <span v-else :class="online ? 'sc-chip-success' : 'sc-chip-warning'">
          {{ online ? '● ' + tt('attendance.readerOnline') : '○ ' + tt('attendance.readerOffline') }}
        </span>
        <NuxtLink to="/admin" class="sc-btn-secondary h-9">Exit kiosk</NuxtLink>
        <AccountMenu />
      </div>
    </header>

    <div v-if="!online && !noDevice" class="bg-sc-honey-100 text-sc-warning-700 px-6 py-2 text-[13px] border-b border-sc-n200">
      The card reader is not responding. Tap a child below to check them in by hand — records are saved exactly the same way.
    </div>

    <div v-if="toast" class="px-6 pt-4">
      <div class="sc-card p-3 font-medium"
           :class="toast.tone==='fever' ? 'border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700'
                 : toast.tone==='err' ? 'border-sc-danger-700 text-sc-danger-700' : 'border-sc-success-700 bg-[#E8F5EF] text-sc-success-700'">
        {{ toast.msg }}
      </div>
    </div>

    <main class="flex-1 p-6 space-y-4">
      <div class="flex gap-3 tnum text-[13px]">
        <span class="sc-chip-success">{{ tt('kiosk.countIn', { n: counts.in }) }}</span>
        <span class="sc-chip-warning">{{ tt('kiosk.countNeedTemp', { n: counts.need }) }}</span>
        <span class="sc-chip-neutral">{{ tt('kiosk.countNotIn', { n: counts.notIn }) }}</span>
        <span class="sc-chip-info">{{ tt('kiosk.countOut', { n: counts.out }) }}</span>
      </div>

      <div class="space-y-5">
        <section v-for="g in sections" :key="g.key">
          <h2 v-if="grouped" class="flex items-baseline gap-2 mb-2 pb-1 border-b border-sc-n200">
            <span class="font-brand text-lg text-sc-ink">{{ g.name || tt('kiosk.noClassroom') }}</span>
            <span class="text-[13px] text-sc-n500 tnum">· {{ g.children.length }}</span>
          </h2>
          <div class="grid gap-3" style="grid-template-columns: repeat(auto-fill, minmax(190px, 1fr))">
            <button v-for="c in g.children" :key="c.id"
              class="sc-card p-3 text-left hover:border-sc-orange transition-colors"
              :class="c.is_fever ? 'border-sc-danger-700' : ''"
              @click="openChild(c)">
              <div class="flex items-center gap-2.5 mb-2">
                <ChildAvatar :name="c.nickname" :file-id="c.photo_file_id" :size="44" :ring="c.state==='IN'" />
                <div class="min-w-0">
                  <div class="font-semibold text-sc-n900 truncate">{{ c.nickname }}</div>
                  <div v-if="c.name !== c.nickname" class="text-[11px] text-sc-n400 truncate">{{ c.name }}</div>
                  <div class="text-[12px] text-sc-n500 truncate">{{ c.classroom }}</div>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                <span :class="stateChip[c.state]">{{ stateWord[c.state] }}</span>
                <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
                <span v-if="c.temperature" :class="c.is_fever ? 'sc-chip-danger' : 'sc-chip-neutral'">{{ c.temperature }}°C</span>
                <span v-if="c.check_in_method" class="sc-chip-neutral">{{ c.check_in_method }}</span>
              </div>
            </button>
          </div>
        </section>
      </div>

      <!-- Path C: development simulator, clearly marked as not the real thing -->
      <section v-if="cfg.deviceSimulator" class="rounded-lg border-2 border-dashed border-sc-n300 p-4 bg-white">
        <h2 class="font-semibold text-sc-n700 mb-1">Test panel — stands in for the Arduino</h2>
        <p class="sc-hint mb-3">Development only. These buttons call the same endpoints the reader will. Rows they create are tagged <code>SIMULATED</code>.</p>
        <div class="flex flex-wrap gap-2 items-end">
          <div>
            <label class="sc-label" for="u">Card UID</label>
            <select id="u" v-model="simUid" class="sc-input w-56">
              <option value="">Unknown card</option>
              <option v-for="c in board.filter(c=>c.nfc_uid)" :key="'c'+c.id" :value="c.nfc_uid">{{ c.nickname }} — {{ c.nfc_uid }}</option>
              <option v-for="u in staffWithCards" :key="'u'+u.id" :value="u.nfc_uid">👤 {{ u.full_name }} — {{ u.nfc_uid }}</option>
            </select>
          </div>
          <button class="sc-btn-secondary" @click="simulate('scan', { uid: simUid })">Simulate NFC tap</button>
          <div>
            <label class="sc-label" for="t">Sensor °C</label>
            <input id="t" v-model="simTemp" class="sc-input w-24" />
          </div>
          <button class="sc-btn-secondary" @click="simulate('temperature', { uid: simUid, celsius: simTemp })">Send temperature</button>
          <button class="sc-btn-secondary" @click="simulate('temperature', { uid: simUid, celsius: 38.1 })">Send fever (38.1)</button>
          <button class="sc-btn-secondary" @click="simulate('heartbeat', { celsius: 'offline' })">Take reader offline</button>
          <button class="sc-btn-secondary" @click="simulate('heartbeat')">Bring reader online</button>
        </div>
      </section>
    </main>

    <!-- Big greeting shown after a successful tap — child or staff -->
    <Transition name="fade">
      <div v-if="greeting" class="fixed inset-0 z-40 grid place-items-center p-6 pointer-events-none">
        <div class="sc-card p-8 max-w-md text-center shadow-lg"
             :class="greeting.isFever ? 'border-sc-danger-700 bg-[#FCEAE7]' : 'border-sc-honey bg-sc-honey-100'">
          <div class="text-4xl mb-2">{{ greeting.isFever ? '🌡️' : '👋' }}</div>
          <template v-if="greeting.isFever">
            <div class="font-brand text-2xl text-sc-danger-700 mb-1">{{ greeting.name }}, please see a teacher</div>
            <p class="text-sc-danger-700">Temperature {{ greeting.celsius }}°C — above the fever threshold.</p>
          </template>
          <template v-else>
            <div class="font-brand text-2xl text-sc-ink">{{ greeting.text }}</div>
            <p v-if="greeting.celsius" class="text-sc-warning-700 mt-2 tnum">Temperature: {{ greeting.celsius }}°C</p>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Path B: manual entry. Always available. -->
    <div v-if="selected" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50" @click.self="selected=null">
      <div class="sc-card p-6 w-full max-w-md space-y-4">
        <div class="flex items-center gap-3">
          <ChildAvatar :name="selected.nickname" :file-id="selected.photo_file_id" :size="56" />
          <div>
            <h2 class="text-lg font-semibold">{{ selected.nickname }}</h2>
            <p v-if="selected.name !== selected.nickname" class="text-[12px] text-sc-n400">{{ selected.name }}</p>
            <p class="sc-hint">{{ selected.classroom }} · {{ stateWord[selected.state] }}</p>
          </div>
        </div>
        <p v-if="selected.allergies" class="sc-chip-danger w-full justify-start">⚠ Allergy: {{ selected.allergies }}</p>

        <template v-if="selected.state==='NOT_IN' || selected.state==='ABSENT'">
          <div>
            <label class="sc-label" for="tp">Temperature °C</label>
            <input id="tp" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6" />
            <p class="sc-hint mt-1">Required to complete a check-in.</p>
          </div>
          <div class="flex gap-2">
            <button class="sc-btn-primary flex-1 h-12" :disabled="busy || !temp" @click="checkIn">Check in</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('sick')">Absent — sick</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('leave')">Leave</button>
          </div>
        </template>

        <template v-else-if="selected.state==='NEED_TEMP'">
          <div>
            <label class="sc-label" for="tp2">Temperature °C</label>
            <input id="tp2" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6" />
          </div>
          <button class="sc-btn-primary w-full h-12" :disabled="busy || !temp" @click="addTemp">Save temperature</button>
        </template>

        <template v-else-if="selected.state==='IN'">
          <div>
            <label class="sc-label" for="pu">Collected by</label>
            <input id="pu" v-model="pickup" class="sc-input" placeholder="Name of the person collecting" />
          </div>
          <button class="sc-btn-primary w-full h-12" :disabled="busy" @click="checkOut">Check out</button>
        </template>

        <template v-else>
          <p class="text-sc-n500">Checked out at {{ new Date(selected.check_out_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit', timeZone:'Asia/Kuala_Lumpur' }) }}
             {{ selected.picked_up_by ? 'with ' + selected.picked_up_by : '' }}.</p>
        </template>

        <button class="sc-btn-secondary w-full" @click="selected=null">Close</button>
      </div>
    </div>
  </div>
</template>

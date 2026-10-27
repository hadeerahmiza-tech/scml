<script setup>
definePageMeta({ layout: 'kiosk' })
const cfg = useRuntimeConfig().public
const { t: tt, dateLocale } = useLang()
const { data: publicSettings } = await usePublicSettings()
const { data: rooms } = await useFetch('/api/staff/classrooms')
const { data: devices, refresh: refreshDevices } = await useFetch('/api/kiosk/devices')
const { data: staffWithCards } = await useFetch('/api/staff/cards')
// '' is every class; otherwise a classroom id, or 'none' for children not yet placed.
const focusKey = ref('')
const { data: board, refresh } = await useFetch('/api/staff/board')

const selected = ref(null)
const temp = ref('')
const busy = ref(false)
const toast = ref(null)
const pickup = ref('')
const pickupOther = ref('')
const pickupPeople = ref([])
const pickupLoading = ref(false)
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
    const text = res.birthday ? tt('kiosk.happyBirthday', { name }) : res.greeting
    greeting.value = { name, text, celsius: res.celsius, isFever: false, birthday: !!res.birthday }
    setTimeout(() => { if (greeting.value?.text === text) greeting.value = null }, 6000)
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
// One rosette per class. With every class on screen they sit side by side; focusing one
// gives it the floor on its own, at a size you can read across a room.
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
const allClasses = computed(() => focusKey.value === '')
const shownGroups = computed(() => allClasses.value
  ? groups.value
  : groups.value.filter((g) => String(g.key) === String(focusKey.value)))
// A single class gets cells big enough to read from a few steps back.
const cellSize = computed(() => (allClasses.value ? 96 : 152))
const hasUnplaced = computed(() => groups.value.some((g) => g.key === 'none'))

// The chips describe what is on screen, so focusing a class narrows them too.
const counts = computed(() => {
  const b = shownGroups.value.flatMap((g) => g.children)
  return {
    in: b.filter(c => c.state === 'IN').length,
    need: b.filter(c => c.state === 'NEED_TEMP').length,
    out: b.filter(c => c.state === 'OUT').length,
    notIn: b.filter(c => c.state === 'NOT_IN').length,
    waiting: b.filter(c => isWaiting(c)).length,
  }
})

/**
 * A child who tapped to go home waits for staff to record who is collecting them. The
 * board is polled, so a tap at the reader opens the choice here within a few seconds.
 * A request older than this is treated as forgotten rather than popping up all day.
 */
const PICKUP_FRESH_MS = 15 * 60 * 1000
// A child in without a temperature yet can still go home; the popup flags it.
const isWaiting = (c) => (c.state === 'IN' || c.state === 'NEED_TEMP') && c.pickup_requested_at
  && Date.now() - new Date(c.pickup_requested_at).getTime() < PICKUP_FRESH_MS
// Closing the choice without checking out must not reopen it on the next poll.
const dismissed = new Set()
const tapKey = (c) => `${c.id}:${c.pickup_requested_at}`
watch(board, (list) => {
  if (selected.value || queueCurrent.value) return
  const next = (list || []).find((c) => isWaiting(c) && !dismissed.has(tapKey(c)))
  if (next) openChild(next)
})
function closeChild() {
  if (selected.value?.pickup_requested_at) dismissed.add(tapKey(selected.value))
  selected.value = null
}

const stateChip = {
  NOT_IN: 'sc-chip-neutral', NEED_TEMP: 'sc-chip-warning', IN: 'sc-chip-success',
  OUT: 'sc-chip-info', ABSENT: 'sc-chip-neutral',
}
const stateWord = computed(() => ({ NOT_IN: tt('attendance.notIn'), NEED_TEMP: tt('attendance.needTemp'), IN: tt('attendance.in'), OUT: tt('attendance.out'), ABSENT: tt('attendance.absent') }))

function say(msg, tone = 'ok') { toast.value = { msg, tone }; setTimeout(() => (toast.value = null), 4000) }

async function openChild(c) {
  selected.value = c
  temp.value = c.temperature ? String(c.temperature) : ''
  pickup.value = ''
  pickupOther.value = ''
  pickupPeople.value = []
  if (c.state === 'IN' || isWaiting(c)) {
    pickupLoading.value = true
    try {
      const r = await $fetch('/api/staff/pickups', { query: { childId: c.id } })
      const people = []
      for (const g of (r.guardians || [])) {
        if (g.can_pickup) people.push({ name: g.name, relationship: g.relationship })
      }
      for (const p of (r.pickups || [])) {
        if (p.is_active) people.push({ name: p.name, relationship: p.relationship })
      }
      pickupPeople.value = people
    } catch (e) { /* fall back to free text */ }
    finally { pickupLoading.value = false }
  }
}
const pickupResolved = computed(() =>
  pickup.value === '__other__' ? pickupOther.value.trim() : pickup.value
)

async function checkIn() {
  busy.value = true
  try {
    const r = await $fetch('/api/staff/checkin', { method: 'POST', body: { childId: selected.value.id, celsius: temp.value || null } })
    if (r.temperature) showGreeting({ ...r.temperature, child: { display_name: selected.value.nickname } })
    say(r.temperature?.is_fever
      ? tt('kiosk.feverChild', { name: selected.value.nickname, c: r.temperature.celsius })
      : tt('kiosk.checkedIn', { name: selected.value.nickname }), r.temperature?.is_fever ? 'fever' : 'ok')
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotCheckIn'), 'err') }
  finally { busy.value = false }
}
/**
 * Register a whole class in one tap, then walk the teacher through temperatures.
 *
 * Each child is a separate check-in request — the same endpoint a single tap uses, so the
 * audit trail and the fever rules are identical. Temperatures come afterwards rather than
 * up front: the point of the one tap is to get a queue of children through the door, and
 * /api/staff/checkin toggles, so it must never be called twice for the same child.
 */
const batchBusy = ref(false)
const tempQueue = ref([])     // [{ child, attendanceId }] waiting for a reading
const tempIdx = ref(0)
const queueTemp = ref('')

const queueCurrent = computed(() => tempQueue.value[tempIdx.value] ?? null)

async function batchCheckIn(group) {
  const waiting = group.children.filter((c) => c.state === 'NOT_IN')
  if (!waiting.length || batchBusy.value) return
  batchBusy.value = true
  const done = []
  const failed = []
  try {
    for (const c of waiting) {
      try {
        const r = await $fetch('/api/staff/checkin', { method: 'POST', body: { childId: c.id } })
        if (r?.attendance_id) done.push({ child: c, attendanceId: r.attendance_id })
      } catch (e) {
        failed.push(c.nickname)
      }
    }
    await refresh()
    if (failed.length) say(tt('kiosk.batchPartly', { n: done.length, failed: failed.join(', ') }), 'err')
    else say(tt('kiosk.batchDone', { n: done.length, name: group.name || tt('kiosk.noClassroom') }))
    if (done.length) { tempQueue.value = done; tempIdx.value = 0; queueTemp.value = '' }
  } finally {
    batchBusy.value = false
  }
}

async function saveQueueTemp() {
  const row = queueCurrent.value
  if (!row || !queueTemp.value) return
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', {
      method: 'POST', body: { attendanceId: row.attendanceId, celsius: queueTemp.value },
    })
    if (r.is_fever) say(tt('kiosk.queueFever', { name: row.child.nickname, c: r.celsius }), 'fever')
    else showGreeting({ ...r, child: { display_name: row.child.nickname } })
    nextInQueue()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { busy.value = false }
}

function nextInQueue() {
  queueTemp.value = ''
  if (tempIdx.value + 1 < tempQueue.value.length) tempIdx.value++
  else closeQueue()
}

function closeQueue() {
  tempQueue.value = []; tempIdx.value = 0; queueTemp.value = ''
  refresh()
}

async function addTemp() {
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: selected.value.attendance_id, celsius: temp.value } })
    showGreeting({ ...r, child: selected.value })
    say(r.is_fever ? tt('kiosk.feverRecorded', { c: r.celsius }) : tt('kiosk.tempRecorded', { c: r.celsius }), r.is_fever ? 'fever' : 'ok')
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { busy.value = false }
}
/** The reading a child left without, taken in the going-home popup; it stays open. */
async function saveTempBeforeLeaving() {
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: selected.value.attendance_id, celsius: temp.value } })
    selected.value = { ...selected.value, state: 'IN', temperature: r.celsius, is_fever: r.is_fever }
    if (r.is_fever) say(tt('kiosk.feverRecorded', { c: r.celsius }), 'fever')
    temp.value = ''
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { busy.value = false }
}
async function checkOut() {
  const who = pickupResolved.value
  if (!who) return say(tt('kiosk.recordCollector'), 'err')
  busy.value = true
  try {
    await $fetch('/api/staff/checkout', { method: 'POST', body: { childId: selected.value.id, pickedUpBy: who } })
    say(tt('kiosk.checkedOutWith', { name: selected.value.nickname, who }))
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotCheckOut'), 'err') }
  finally { busy.value = false }
}
async function markAbsent(reason) {
  busy.value = true
  try {
    await $fetch('/api/staff/absent', { method: 'POST', body: { childId: selected.value.id, reason } })
    say(tt('kiosk.markedAbsent', { name: selected.value.nickname, reason: tt(reason === 'sick' ? 'kiosk.absentSick' : 'kiosk.leave') }))
    selected.value = null; await refresh()
  } finally { busy.value = false }
}
async function simulate(action, body = {}) {
  try {
    if (action === 'temperature' && lastCheckId.value) body = { ...body, checkId: lastCheckId.value }
    const r = await $fetch('/api/kiosk/simulate', { method: 'POST', body: { action, ...body } })
    if (r.result === 'STAFF_NEED_TEMP') lastCheckId.value = r.checkId
    if (r.result === 'STAFF_CHECKED') lastCheckId.value = null
    say(tt('kiosk.simulated', { action, result: r.result || 'ok' }))
    showGreeting(r)
    await refresh(); await refreshDevices()
  } catch (e) { say(e?.data?.message || tt('kiosk.simulatorFailed'), 'err') }
}
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="h-16 bg-white border-b border-sc-n200 flex items-center px-6 gap-4 shrink-0">
      <BrandLogo class="h-9 w-auto max-w-[180px]" />
      <div>
        <div class="font-brand text-xl text-sc-ink leading-tight">{{ tt('attendance.checkIn') }}</div>
        <div class="text-[11px] text-sc-n500 leading-tight">{{ publicSettings?.group_name }}</div>
      </div>
      <select v-model="focusKey" class="sc-input w-48 ml-4" :aria-label="tt('kiosk.chooseClass')">
        <option value="">{{ tt('kiosk.allClasses') }}</option>
        <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
        <option v-if="hasUnplaced" value="none">{{ tt('kiosk.noClassroom') }}</option>
      </select>
      <div class="ml-auto flex items-center gap-3 text-[13px]">
        <span v-if="noDevice" class="sc-chip-neutral">○ {{ tt('kiosk.manualCheckIn') }}</span>
        <span v-else :class="online ? 'sc-chip-success' : 'sc-chip-warning'">
          {{ online ? '● ' + tt('attendance.readerOnline') : '○ ' + tt('attendance.readerOffline') }}
        </span>
        <NuxtLink to="/admin" class="sc-btn-secondary h-9">{{ tt('kiosk.exit') }}</NuxtLink>
        <AccountMenu />
      </div>
    </header>

    <div v-if="!online && !noDevice" class="bg-sc-honey-100 text-sc-warning-700 px-6 py-2 text-[13px] border-b border-sc-n200">
      {{ tt('kiosk.readerDown') }}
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
        <span v-if="counts.waiting" class="sc-chip-warning">{{ tt('kiosk.countWaiting', { n: counts.waiting }) }}</span>
      </div>

      <!-- One rosette per class side by side, or a single big one when focused -->
      <div class="flex flex-wrap items-start justify-center gap-x-6 gap-y-8">
        <HoneycombClass v-for="g in shownGroups" :key="g.key"
          :group="g" :cell="cellSize" :busy="batchBusy"
          :focused="!allClasses"
          @open="openChild" @batch="batchCheckIn"
          @focus="(k) => (focusKey = k)" />
      </div>

      <p v-if="!shownGroups.length" class="text-center text-sc-n500 py-10">{{ tt('kiosk.noChildren') }}</p>

      <div v-if="!allClasses" class="text-center">
        <button class="sc-btn-secondary h-9" @click="focusKey = ''">{{ tt('kiosk.backToAll') }}</button>
      </div>

      <!-- Path C: development simulator, clearly marked as not the real thing -->
      <section v-if="cfg.deviceSimulator" class="rounded-lg border-2 border-dashed border-sc-n300 p-4 bg-white">
        <h2 class="font-semibold text-sc-n700 mb-1">{{ tt('kiosk.testPanel') }}</h2>
        <p class="sc-hint mb-3">{{ tt('kiosk.testPanelHint') }} <code>SIMULATED</code>.</p>
        <div class="flex flex-wrap gap-2 items-end">
          <div>
            <label class="sc-label" for="u">{{ tt('kiosk.cardUid') }}</label>
            <select id="u" v-model="simUid" class="sc-input w-56">
              <option value="">{{ tt('kiosk.unknownCard') }}</option>
              <option v-for="c in board.filter(c=>c.nfc_uid)" :key="'c'+c.id" :value="c.nfc_uid">{{ c.nickname }} — {{ c.nfc_uid }}</option>
              <option v-for="u in staffWithCards" :key="'u'+u.id" :value="u.nfc_uid">👤 {{ u.full_name }} — {{ u.nfc_uid }}</option>
            </select>
          </div>
          <button class="sc-btn-secondary" @click="simulate('scan', { uid: simUid })">{{ tt('kiosk.simulateTap') }}</button>
          <div>
            <label class="sc-label" for="t">{{ tt('kiosk.sensorC') }}</label>
            <input id="t" v-model="simTemp" class="sc-input w-24" />
          </div>
          <button class="sc-btn-secondary" @click="simulate('temperature', { uid: simUid, celsius: simTemp })">{{ tt('kiosk.sendTemp') }}</button>
          <button class="sc-btn-secondary" @click="simulate('temperature', { uid: simUid, celsius: 38.1 })">{{ tt('kiosk.sendFever') }}</button>
          <button class="sc-btn-secondary" @click="simulate('heartbeat', { celsius: 'offline' })">{{ tt('kiosk.readerOffline') }}</button>
          <button class="sc-btn-secondary" @click="simulate('heartbeat')">{{ tt('kiosk.readerOnline') }}</button>
        </div>
      </section>
    </main>

    <!-- Big greeting shown after a successful tap — child or staff -->
    <Transition name="fade">
      <div v-if="greeting" class="fixed inset-0 z-[60] grid place-items-center p-6 pointer-events-none">
        <div class="sc-card p-8 max-w-md text-center shadow-lg"
             :class="greeting.isFever ? 'border-sc-danger-700 bg-[#FCEAE7]' : 'border-sc-orange bg-sc-orange-50'">
          <div class="text-4xl mb-2">{{ greeting.isFever ? '🌡️' : greeting.birthday ? '🎂' : '👋' }}</div>
          <template v-if="greeting.isFever">
            <div class="font-brand text-2xl text-sc-danger-700 mb-1">{{ tt('kiosk.seeTeacher', { name: greeting.name }) }}</div>
            <p class="text-sc-danger-700">{{ tt('kiosk.aboveThreshold', { c: greeting.celsius }) }}</p>
          </template>
          <template v-else>
            <div class="font-brand text-2xl text-sc-ink">{{ greeting.text }}</div>
            <p v-if="greeting.celsius" class="text-sc-warning-700 mt-2 tnum">{{ tt('kiosk.temperatureIs', { c: greeting.celsius }) }}</p>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Path B: manual entry. Always available. -->
    <div v-if="selected" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50" @click.self="closeChild">
      <div class="sc-card p-6 w-full max-w-md space-y-4">
        <div class="flex items-center gap-3">
          <ChildAvatar :name="selected.nickname" :file-id="selected.photo_file_id" :size="56" />
          <div>
            <h2 class="text-lg font-semibold">{{ selected.nickname }}</h2>
            <p v-if="selected.name !== selected.nickname" class="text-[12px] text-sc-n400">{{ selected.name }}</p>
            <p class="sc-hint">{{ selected.classroom }} · {{ stateWord[selected.state] }}</p>
          </div>
        </div>
        <p v-if="selected.allergies" class="sc-chip-danger w-full justify-start">⚠ {{ tt('children.allergyWarning') }} {{ selected.allergies }}</p>

        <template v-if="selected.state==='NOT_IN' || selected.state==='ABSENT'">
          <div>
            <label class="sc-label" for="tp">{{ tt('kiosk.temperatureC') }}</label>
            <input id="tp" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6" />
            <p class="sc-hint mt-1">{{ tt('kiosk.tempRequired') }}</p>
          </div>
          <div class="flex gap-2">
            <button class="sc-btn-primary flex-1 h-12" :disabled="busy || !temp" @click="checkIn">{{ tt('attendance.checkIn') }}</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('sick')">{{ tt('kiosk.absentSick') }}</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('leave')">{{ tt('kiosk.leave') }}</button>
          </div>
        </template>

        <template v-else-if="selected.state==='NEED_TEMP' && !isWaiting(selected)">
          <div>
            <label class="sc-label" for="tp2">{{ tt('kiosk.temperatureC') }}</label>
            <input id="tp2" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6" />
          </div>
          <button class="sc-btn-primary w-full h-12" :disabled="busy || !temp" @click="addTemp">{{ tt('kiosk.saveTemp') }}</button>
        </template>

        <template v-else-if="selected.state==='IN' || isWaiting(selected)">
          <p v-if="isWaiting(selected)" class="sc-chip-warning w-full justify-start text-[13px]">
            {{ tt('kiosk.tappedToGoHome', { name: selected.nickname }) }}
          </p>
          <div v-if="selected.state==='NEED_TEMP'" class="rounded-md border border-sc-warning-700 bg-sc-honey-50 p-2 space-y-2">
            <p class="text-[13px] text-sc-warning-700">🌡 {{ tt('noTemp.kiosk') }}</p>
            <div class="flex gap-2">
              <input v-model="temp" inputmode="decimal" class="sc-input h-9 w-24 tnum" placeholder="36.6" :aria-label="tt('kiosk.temperatureC')" />
              <button class="sc-btn-secondary h-9" :disabled="busy || !temp" @click="saveTempBeforeLeaving">{{ tt('common.save') }}</button>
            </div>
          </div>
          <div>
            <label class="sc-label" for="pu">{{ tt('cp.collectedBy') }}</label>
            <div v-if="pickupLoading" class="text-[13px] text-sc-n500 py-2">{{ tt('common.loading') }}</div>
            <template v-else>
              <div v-if="pickupPeople.length" class="flex flex-wrap gap-2 mb-2">
                <button v-for="p in pickupPeople" :key="p.name" type="button"
                        class="px-4 py-2 rounded-lg border text-sm font-medium transition-colors"
                        :class="pickup === p.name ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'bg-white border-sc-n300 text-sc-n700 hover:border-sc-n400'"
                        @click="pickup = pickup === p.name ? '' : p.name; pickupOther = ''">
                  {{ p.name }}<span class="font-normal text-[12px] ml-1 opacity-60">{{ tt('rel.' + p.relationship) }}</span>
                </button>
                <button type="button"
                        class="px-4 py-2 rounded-lg border text-sm font-medium transition-colors"
                        :class="pickup === '__other__' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'bg-white border-sc-n300 text-sc-n700 hover:border-sc-n400'"
                        @click="pickup = pickup === '__other__' ? '' : '__other__'">
                  {{ tt('kiosk.other') }}
                </button>
              </div>
              <input v-if="!pickupPeople.length || pickup === '__other__'" id="pu-other"
                     v-model="pickupOther" class="sc-input"
                     :placeholder="tt('kiosk.collectorName')" />
            </template>
          </div>
          <button class="sc-btn-primary w-full h-12" :disabled="busy || !pickupResolved" @click="checkOut">{{ tt('kiosk.checkOut') }}</button>
        </template>

        <template v-else>
          <p class="text-sc-n500">{{ tt(selected.picked_up_by ? 'kiosk.checkedOutAtWith' : 'kiosk.checkedOutAt', {
            time: new Date(selected.check_out_at).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }),
            who: selected.picked_up_by }) }}</p>
        </template>

        <button class="sc-btn-secondary w-full" @click="closeChild">{{ tt('common.close') }}</button>
      </div>
    </div>
  
    <!-- After a one-tap class register: take each child's temperature in turn -->
    <div v-if="queueCurrent" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50">
      <div class="sc-card p-6 w-full max-w-sm">
        <div class="flex items-baseline justify-between mb-1">
          <h2 class="text-lg font-semibold">{{ tt('kiosk.temperatureFor', { name: queueCurrent.child.nickname }) }}</h2>
          <span class="text-[13px] text-sc-n500 tnum">{{ tempIdx + 1 }}/{{ tempQueue.length }}</span>
        </div>
        <p v-if="queueCurrent.child.allergies" class="sc-chip-danger mb-2">⚠ {{ queueCurrent.child.allergies }}</p>
        <p class="sc-hint mb-3">{{ tt('kiosk.queueHint') }}</p>

        <label class="sc-label" for="qt">{{ tt('kiosk.temperatureC') }}</label>
        <input id="qt" v-model="queueTemp" inputmode="decimal" placeholder="36.6"
               class="sc-input text-2xl h-14 tnum" @keyup.enter="saveQueueTemp" />

        <div class="flex gap-2 mt-4">
          <button class="sc-btn-primary flex-1 h-12" :disabled="busy || !queueTemp" @click="saveQueueTemp">
            {{ tempIdx + 1 < tempQueue.length ? tt('kiosk.saveAndNext') : tt('common.save') }}
          </button>
          <button class="sc-btn-secondary h-12" :disabled="busy" @click="nextInQueue">{{ tt('kiosk.skip') }}</button>
        </div>
        <button class="sc-btn-ghost w-full mt-2 h-9 text-[13px]" @click="closeQueue">{{ tt('kiosk.finishLater') }}</button>
      </div>
    </div>
</div>
</template>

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
// Taps saved on the tablet while the internet was down (useTapQueue), sent once it is back.
const { taps: savedTaps, save: saveTap, remove: removeTap, noteServerTime } = useTapQueue()
const { data: boardData, refresh, error: boardError } = await useFetch('/api/staff/board', {
  // Each answer tells the tablet the server's time, so a saved tap is stamped correctly
  // even on a tablet whose own clock is off.
  onResponse({ response }) { noteServerTime(response.headers.get('date')) },
})
// The last board that loaded. A failed refresh (the Wi-Fi drops) empties boardData; the
// screen keeps showing the children so staff can still check them in by hand meanwhile.
const board = ref(boardData.value || [])
watch(boardData, (v) => { if (v) board.value = v })
const { user, logout } = useAuth()
// A reading outside 34.0–42.0 °C: warn, and save only if staff choose to (TempRangeWarning).
const { confirmTemp } = useTempCheck()
/** After an out-of-range reading was saved anyway: stays up until someone closes it. */
function sayFlagged(r) { if (r?.out_of_range) say(tt('tempCheck.savedFlagged', { c: Number(r.celsius).toFixed(1) }), 'fever') }
// Signed in by tapping a staff card on this tablet, not with a password: everything
// recorded here goes under that person, and leaving Check-in signs them out.
const cardSession = computed(() => !!user.value?.kiosk)
// Card sign-in on this tablet: an admin signed in with their password turns it on here.
const { data: tablet, refresh: refreshTablet } = await useFetch('/api/kiosk/tablet', { default: () => ({ approved: false, canManage: false }) })
const tabletBusy = ref(false)
async function setTablet(on) {
  tabletBusy.value = true
  try {
    await $fetch('/api/kiosk/tablet', { method: 'POST', body: { on } })
    await refreshTablet()
    say(tt(on ? 'kiosk.cardSignInOn' : 'kiosk.cardSignInOff'))
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { tabletBusy.value = false }
}
// Whether leaving this screen needs the kiosk PIN (set by a super admin in Settings).
// When the answer can't be had, assume it does: the PIN dialog lets staff through anyway
// if none is set (/api/kiosk/unlock), so failing closed costs nothing.
const { data: lock, refresh: refreshLock } = await useFetch('/api/kiosk/lock', { default: () => ({ pin: true }) })
// Whether a child checked out earlier may come back in today, and the reasons to pick from.
const { data: reentry } = await useFetch('/api/staff/reentry-policy', { default: () => ({ enabled: false, reasons: [] }) })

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
let lockTimer = null
onMounted(() => {
  pollTimer = setInterval(() => { refresh(); refreshDevices() }, 4000)
  // Also keeps the header's Sign out hidden once a PIN is set elsewhere.
  lockTimer = setInterval(() => { refreshLock() }, 60000)
})
onUnmounted(() => { if (pollTimer) clearInterval(pollTimer); if (lockTimer) clearInterval(lockTimer) })

// The reader plugged into this tablet, through the Si Comel Kiosk app (useCardReader).
// In an ordinary browser `reader.native` is false and none of this shows.
const { reader, listenForCards, warnNotRecorded, failureKind } = useCardReader()


/** Back to sign-in, and to this screen afterwards, once the staff session has run out. */
function signInAgain() {
  if (!import.meta.client) return
  // Forget the account first, or the sign-in page sees someone signed in and sends them on.
  user.value = null
  navigateTo({ path: '/login', query: { next: '/kiosk' } })
}

// The board refreshes every few seconds, so it is the first to notice a dropped network
// or an expired sign-in, even with nobody tapping.
const connectionLost = ref(false)
watch(boardError, (e) => {
  if (!e) { connectionLost.value = false; return }
  const kind = failureKind(e)
  if (kind === 'signedOut') signInAgain()
  else if (kind === 'offline') connectionLost.value = true
})
let stopListening = null
onMounted(() => { stopListening = listenForCards(onTap) })
onUnmounted(() => stopListening?.())

// The tablet itself says when its Wi-Fi drops or returns, sooner than the next refresh.
const browserOffline = ref(false)
const offline = computed(() => browserOffline.value || connectionLost.value)
function wentOffline() { browserOffline.value = true }
function cameOnline() { browserOffline.value = false; refresh() }
onMounted(() => {
  browserOffline.value = navigator.onLine === false
  window.addEventListener('offline', wentOffline)
  window.addEventListener('online', cameOnline)
  sendSavedTaps()
})
onUnmounted(() => {
  window.removeEventListener('offline', wentOffline)
  window.removeEventListener('online', cameOnline)
})

/** Whose card this is, from the last board that loaded: the screen can still greet them offline. */
function nameForCard(uid) {
  const c = (board.value || []).find((x) => x.nfc_uid === uid)
  if (c) return c.nickname || c.name
  return (staffWithCards.value || []).find((x) => x.nfc_uid === uid)?.full_name || ''
}

/**
 * No internet: keep the tap on the tablet with the time it was made, and say so. Only if
 * the tablet cannot keep it either is the child told it did not count.
 */
function saveOffline(uid) {
  const name = nameForCard(uid)
  if (!saveTap(uid, name)) { warnNotRecorded('offline'); return }
  say(name ? tt('kiosk.tapSavedName', { name }) : tt('kiosk.tapSaved'))
}

/**
 * Send the saved taps, oldest first, once the server answers again. Each goes through the
 * same tap as a live one, stamped with when it really happened. Staff then take the
 * temperatures and record collections from the board, as with any tap. A tap the server
 * refuses (one saved on an earlier day) is dropped and named, so it can be done by hand.
 */
let sendingNow = false
const sendingSaved = ref(false)
async function sendSavedTaps() {
  if (sendingNow || !savedTaps.value.length || browserOffline.value) return
  sendingNow = true; sendingSaved.value = true
  let sent = 0
  const refused = []
  try {
    for (const tap of [...savedTaps.value]) {
      try {
        await $fetch('/api/kiosk/tap', { method: 'POST', body: { uid: tap.uid, at: tap.at } })
        removeTap(tap.id); sent++
        connectionLost.value = false
      } catch (e) {
        const kind = failureKind(e)
        if (kind === 'offline') { connectionLost.value = true; break }
        if (kind === 'signedOut') { signInAgain(); break }
        removeTap(tap.id); refused.push(tap.name || tt('kiosk.unknownCard'))
      }
    }
  } finally { sendingNow = false; sendingSaved.value = false }
  if (sent) await refresh()
  if (refused.length) say(tt('kiosk.savedTapsRefused', { n: refused.length, names: refused.join(', ') }), 'err')
  else if (sent) say(tt('kiosk.savedTapsSent', { n: sent }))
}
// Every refresh that gets through is a sign the connection is back.
watch(boardData, (v) => { if (v) sendSavedTaps() })

/**
 * Readings still to take after a tap: [{ kind: 'child' | 'staff', id, name, allergies }].
 * A queue, because the next child may tap while the first one's forehead is being read.
 */
const tapTemps = ref([])
const tapTemp = ref('')
const tapCurrent = computed(() => tapTemps.value[0] ?? null)
/** A child's photo, from the board (a tap's reply does not carry it). */
const photoOf = (childId) => (board.value || []).find((c) => c.id === childId)?.photo_file_id ?? null

// Taps waiting for the server, so the screen can say "Reading card…" straight away.
const tapsPending = ref(0)

function queueChildTemp(r, name) {
  if (!tapTemps.value.some((x) => x.kind === 'child' && x.id === r.attendance_id))
    tapTemps.value.push({ kind: 'child', id: r.attendance_id, childId: r.child?.id, name, allergies: r.child?.allergies })
}

async function onTap(uid) {
  // The tablet knows it has no network: no point waiting for a request to fail.
  if (browserOffline.value) { saveOffline(uid); return }
  tapsPending.value++
  try {
    const r = await $fetch('/api/kiosk/tap', { method: 'POST', body: { uid } })
    connectionLost.value = false
    const name = r.child?.display_name || r.staff?.nickname || ''
    switch (r.result) {
      case 'NEED_TEMP':
        queueChildTemp(r, name)
        break
      case 'STAFF_NEED_TEMP':
        if (!tapTemps.value.some((x) => x.kind === 'staff' && x.id === r.checkId))
          tapTemps.value.push({ kind: 'staff', id: r.checkId, name })
        break
      case 'STAFF_CHECKED':
        showGreeting(r)
        break
      case 'DUPLICATE':
        // Checked in without a temperature ("Later"): this tap is the chance to take it.
        if (r.needs_temp) queueChildTemp(r, name)
        else say(tt('kiosk.tapAlreadyIn', { name }))
        break
      case 'ALREADY_OUT':
        // With re-entry on, the board opens the "coming back in" choice by itself.
        if (!reentry.value?.enabled) say(tt('kiosk.tapAlreadyOut', { name }), 'err')
        break
      case 'UNKNOWN_CARD':
        say(r.assigning ? tt('kiosk.tapForAssign') : tt('kiosk.tapUnknown'), r.assigning ? 'ok' : 'err')
        break
      // PENDING_PICKUP: the board opens "who is collecting?" as soon as it refreshes.
    }
    await refresh()
  } catch (e) {
    // Never a quiet failure: the child must not walk off thinking they are in. With the
    // network down the tap is kept and sent later instead.
    const kind = failureKind(e)
    if (kind === 'offline') { connectionLost.value = true; saveOffline(uid); return }
    warnNotRecorded(kind, e?.data?.message)
    if (kind === 'signedOut') signInAgain()
  } finally { tapsPending.value-- }
}

async function saveTapTemp() {
  const row = tapCurrent.value
  if (!row || !tempValid(tapTemp.value)) return
  const v = tapTemp.value
  if (!(await confirmTemp(v))) { tapTemp.value = ''; return }
  busy.value = true
  try {
    const r = row.kind === 'child'
      ? await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: row.id, celsius: v, outOfRangeOk: tempOutOfRange(v) } })
      : await $fetch('/api/kiosk/staff-temperature', { method: 'POST', body: { checkId: row.id, celsius: v, outOfRangeOk: tempOutOfRange(v) } })
    sayFlagged(r)
    if (row.kind === 'child' && r.is_fever) openFever({ attendance_id: row.id, id: row.childId, nickname: row.name, temperature: r.celsius })
    showGreeting({ ...r, child: { display_name: row.name } })
    nextTapTemp()
    await refresh()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { busy.value = false }
}
/** Later: the child stays on the board as "needs temperature", as with any check-in. */
function nextTapTemp() { tapTemps.value.shift(); tapTemp.value = '' }

const greeting = ref(null)   // { name, text, celsius, isFever } — shown big, then fades

function showGreeting(res) {
  if (res?.greeting) {
    const name = res.child?.display_name || res.staff?.nickname || ''
    const text = res.birthday ? tt('kiosk.happyBirthday', { name }) : res.greeting
    greeting.value = { name, text, celsius: res.celsius, isFever: false, birthday: !!res.birthday }
    setTimeout(() => { if (greeting.value?.text === text) greeting.value = null }, 6000)
  } else if (res?.is_fever && res?.staff) {
    // A child's fever opens the fever pop-up instead (FeverDecision); a staff member's has
    // no decision to make, so it is only shown.
    const name = res.child?.display_name || res.staff?.nickname || ''
    greeting.value = { name, text: null, celsius: res.celsius, isFever: true }
    setTimeout(() => { greeting.value = null }, 6000)
  }
}

const online = computed(() => (devices.value || []).some(d => d.online))
// With no device registered at all, this is a manual-only centre: say that plainly
// rather than reporting a reader as "offline". On the tablet the reader is the one
// plugged into it, so its own status stands in for the ESP32's.
const noDevice = computed(() => !reader.value.native && (devices.value || []).length === 0)
const readerUp = computed(() => reader.value.native ? reader.value.connected : online.value)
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
const cellSize = computed(() => Math.round((allClasses.value ? 96 : 152) * zoom.value))

/**
 * The honeycomb's own zoom, separate from the page: screens differ, so some tablets want
 * the cells bigger while the header stays as it is. − / + or a two-finger pinch on the
 * honeycomb; each tablet remembers its own.
 */
const ZOOM_KEY = 'sc_kiosk_zoom'
const ZOOM_MIN = 0.6
const ZOOM_MAX = 2.5
const zoom = ref(1)
const clampZoom = (z) => Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100
function setZoom(z) {
  zoom.value = clampZoom(z)
  try { localStorage.setItem(ZOOM_KEY, String(zoom.value)) } catch { /* private mode */ }
}
onMounted(() => {
  const z = Number(localStorage.getItem(ZOOM_KEY))
  if (z) zoom.value = clampZoom(z)
})
let pinch = null
const fingerGap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
function pinchStart(e) {
  if (e.touches.length === 2) pinch = { gap: fingerGap(e.touches), zoom: zoom.value }
}
function pinchMove(e) {
  if (!pinch || e.touches.length !== 2) return
  e.preventDefault()   // the page itself must not zoom
  zoom.value = clampZoom(pinch.zoom * fingerGap(e.touches) / pinch.gap)
}
function pinchEnd(e) {
  if (pinch && e.touches.length < 2) { setZoom(zoom.value); pinch = null }
}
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
    returning: b.filter(c => isReturning(c)).length,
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
// A child already checked out who taps their card again, waiting to be let back in.
const isReturning = (c) => c.state === 'OUT' && reentry.value?.enabled && c.reentry_requested_at
  && Date.now() - new Date(c.reentry_requested_at).getTime() < PICKUP_FRESH_MS
// Closing the choice without acting must not reopen it on the next poll.
const dismissed = new Set()
const tapKey = (c) => `${c.id}:${c.pickup_requested_at || c.reentry_requested_at}`
watch(board, (list) => {
  syncSelected(list || [])
  syncFever(list || [])
  if (feverChild.value || selected.value || queueCurrent.value || tapCurrent.value) return
  const next = (list || []).find((c) => (isWaiting(c) || isReturning(c)) && !dismissed.has(tapKey(c)))
  if (next) openChild(next)
})

/**
 * Keep an open pop-up in step with the board. A child can tap in, or be checked out on
 * another tablet, while staff have them open here; acting on the old status would do the
 * wrong thing. Whatever was typed (a temperature, a collector) is kept.
 */
const statusNote = ref('')
function syncSelected(list) {
  const open = selected.value
  if (!open) return
  const fresh = list.find((c) => c.id === open.id)
  if (!fresh) return
  if (fresh.state !== open.state) {
    statusNote.value = tt('kiosk.statusChanged', { state: stateWord.value[fresh.state] })
    if ((fresh.state === 'IN' || fresh.state === 'NEED_TEMP') && !pickupPeople.value.length) loadPickupPeople(fresh.id)
  }
  selected.value = { ...open, ...fresh }
}

/**
 * The fever pop-up. A child whose latest reading is a fever, still here, and nobody has
 * decided about yet. It opens over anything else on screen, on every tablet, until one
 * of them answers it; "Decide later" quiets it on this tablet until the child is opened.
 */
const feverChild = ref(null)
const feverDismissed = new Set()
const feverKey = (c) => `${c.attendance_id}:${c.temperature}`
const pendingFever = (c) => c.is_fever && !c.fever_decision && (c.state === 'IN' || c.state === 'NEED_TEMP')
function openFever(c) { if (!feverChild.value || feverChild.value.attendance_id === c.attendance_id) feverChild.value = c }
function syncFever(list) {
  const open = feverChild.value
  if (open) {
    const fresh = list.find((c) => c.attendance_id === open.attendance_id)
    if (fresh && !pendingFever(fresh)) feverChild.value = null    // answered elsewhere
    return
  }
  const next = list.find((c) => pendingFever(c) && !feverDismissed.has(feverKey(c)))
  if (next) feverChild.value = next
}
function feverLater() {
  if (feverChild.value) feverDismissed.add(feverKey(feverChild.value))
  feverChild.value = null
}
async function feverDone({ decision, who }) {
  const name = feverChild.value?.nickname
  const childId = feverChild.value?.id
  feverChild.value = null
  if (decision === 'SEND_HOME') say(tt('fever.sentHome', { name, who }))
  else if (decision === 'ALLOW') say(tt('fever.allowed', { name }), 'err')
  if (selected.value && selected.value.id === childId) closeChild()
  await refresh()
}
function closeChild() {
  if (selected.value?.pickup_requested_at || selected.value?.reentry_requested_at) dismissed.add(tapKey(selected.value))
  selected.value = null
  statusNote.value = ''
}

const stateChip = {
  NOT_IN: 'sc-chip-neutral', NEED_TEMP: 'sc-chip-warning', IN: 'sc-chip-success',
  OUT: 'sc-chip-info', ABSENT: 'sc-chip-neutral',
}
const stateWord = computed(() => ({ NOT_IN: tt('attendance.notIn'), NEED_TEMP: tt('attendance.needTemp'), IN: tt('attendance.in'), OUT: tt('attendance.out'), ABSENT: tt('attendance.absent') }))

/**
 * A message across the top of the screen, above any pop-up. A fever or a warning stays
 * until someone closes it; anything else goes after a few seconds. Each message has its
 * own timer, so an old one never clears a newer one early.
 */
let toastSeq = 0
function say(msg, tone = 'ok') {
  const id = ++toastSeq
  toast.value = { msg, tone, id }
  if (tone !== 'fever') setTimeout(() => { if (toast.value?.id === id) toast.value = null }, tone === 'err' ? 7000 : 4000)
}

async function openChild(c) {
  // A fever nobody has decided about comes first.
  if (pendingFever(c)) {
    feverDismissed.delete(feverKey(c))
    feverChild.value = c
    return
  }
  selected.value = c
  statusNote.value = ''
  temp.value = c.temperature ? String(c.temperature) : ''
  pickup.value = ''
  pickupOther.value = ''
  pickupPeople.value = []
  if (c.state === 'IN' || isWaiting(c)) await loadPickupPeople(c.id)
}
async function loadPickupPeople(childId) {
  pickupLoading.value = true
  try {
    const r = await $fetch('/api/staff/pickups', { query: { childId } })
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
const pickupResolved = computed(() =>
  pickup.value === '__other__' ? pickupOther.value.trim() : pickup.value
)

async function checkIn() {
  const v = temp.value
  if (v && !(await confirmTemp(v))) { temp.value = ''; return }
  busy.value = true
  try {
    const r = await $fetch('/api/staff/checkin', { method: 'POST', body: { childId: selected.value.id, celsius: v || null, outOfRangeOk: tempOutOfRange(v) } })
    sayFlagged(r.temperature)
    if (r.temperature) showGreeting({ ...r.temperature, child: { display_name: selected.value.nickname } })
    if (r.temperature?.is_fever)
      openFever({ attendance_id: r.attendance_id, id: selected.value.id, nickname: selected.value.nickname, temperature: r.temperature.celsius })
    else if (!r.temperature?.out_of_range) say(tt('kiosk.checkedIn', { name: selected.value.nickname }))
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
  if (!row || !tempValid(queueTemp.value)) return
  const v = queueTemp.value
  if (!(await confirmTemp(v))) { queueTemp.value = ''; return }
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', {
      method: 'POST', body: { attendanceId: row.attendanceId, celsius: v, outOfRangeOk: tempOutOfRange(v) },
    })
    sayFlagged(r)
    if (r.is_fever) openFever({ attendance_id: row.attendanceId, id: row.child.id, nickname: row.child.nickname, temperature: r.celsius })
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
  const v = temp.value
  if (!(await confirmTemp(v))) { temp.value = ''; return }
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: selected.value.attendance_id, celsius: v, outOfRangeOk: tempOutOfRange(v) } })
    showGreeting({ ...r, child: selected.value })
    if (r.is_fever) openFever({ attendance_id: selected.value.attendance_id, id: selected.value.id, nickname: selected.value.nickname, temperature: r.celsius })
    if (r.out_of_range) sayFlagged(r)
    else if (!r.is_fever) say(tt('kiosk.tempRecorded', { c: r.celsius }))
    selected.value = null; await refresh()
  } catch (e) { say(e?.data?.message || tt('kiosk.couldNotSave'), 'err') }
  finally { busy.value = false }
}
/** The reading a child left without, taken in the going-home popup; it stays open. */
async function saveTempBeforeLeaving() {
  const v = temp.value
  if (!(await confirmTemp(v))) { temp.value = ''; return }
  busy.value = true
  try {
    const r = await $fetch('/api/staff/temperature', { method: 'POST', body: { attendanceId: selected.value.attendance_id, celsius: v, outOfRangeOk: tempOutOfRange(v) } })
    selected.value = { ...selected.value, state: 'IN', temperature: r.celsius, is_fever: r.is_fever, temp_out_of_range: r.out_of_range }
    if (r.out_of_range) sayFlagged(r)
    else if (r.is_fever) say(tt('kiosk.feverRecorded', { c: r.celsius }), 'fever')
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
/**
 * Leaving the check-in screen: straight away, or with the kiosk PIN when one is set.
 * A card session signs out, so the dashboard needs a password sign-in.
 */
const leaveKiosk = () => (cardSession.value ? logout() : navigateTo(homeFor(user.value)))
const exitOpen = ref(false)
const exitPin = ref('')
const exitErr = ref('')
const exitBusy = ref(false)
async function exitKiosk() {
  // Ask again now. The tablet keeps this screen open all day, so a PIN set since it
  // opened (or a check that failed then) must still be asked for.
  let pin = true
  try { pin = !!(await $fetch('/api/kiosk/lock')).pin } catch { /* fail closed */ }
  lock.value = { pin }
  if (!pin) return leaveKiosk()
  exitPin.value = ''; exitErr.value = ''; exitOpen.value = true
}
async function submitExit() {
  exitBusy.value = true; exitErr.value = ''
  try {
    await $fetch('/api/kiosk/unlock', { method: 'POST', body: { pin: exitPin.value } })
    exitOpen.value = false
    await leaveKiosk()
  } catch (e) {
    exitErr.value = e?.data?.message || tt('kiosk.couldNotSave')
    exitPin.value = ''
  } finally { exitBusy.value = false }
}

const hm = (d) => d ? new Date(d).toLocaleTimeString(dateLocale.value, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }) : '—'
/** A child checked out earlier has been let back in (ReentryForm did the saving). */
async function backIn(r) {
  if (r.temperature) showGreeting({ ...r.temperature, child: { display_name: selected.value.nickname } })
  if (r.temperature?.is_fever)
    openFever({ attendance_id: r.attendance_id, id: selected.value.id, nickname: selected.value.nickname, temperature: r.temperature.celsius })
  else say(tt('reentry.backIn', { name: selected.value.nickname, reason: reentryReasonLabel(tt, r.reason, r.reason_note) }))
  selected.value = null; await refresh()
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
    <!-- wraps onto a second row on a narrow tablet rather than running off the side -->
    <header class="min-h-16 bg-white border-b border-sc-n200 flex flex-wrap items-center px-4 sm:px-6 py-2 gap-x-4 gap-y-2 shrink-0">
      <BrandLogo class="h-9 w-auto min-w-0 max-w-[140px] sm:max-w-[180px]" />
      <div class="min-w-0">
        <div class="font-brand text-xl text-sc-ink leading-tight">{{ tt('attendance.checkIn') }}</div>
        <div class="text-[11px] text-sc-n500 leading-tight">{{ publicSettings?.group_name }}</div>
      </div>
      <select v-model="focusKey" class="sc-input w-44 sm:w-48" :aria-label="tt('kiosk.chooseClass')">
        <option value="">{{ tt('kiosk.allClasses') }}</option>
        <ClassOptions :rooms="rooms" />
        <option v-if="hasUnplaced" value="none">{{ tt('kiosk.noClassroom') }}</option>
      </select>
      <div class="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3 text-[13px]">
        <span v-if="noDevice" class="sc-chip-neutral">○ {{ tt('kiosk.manualCheckIn') }}</span>
        <span v-else-if="reader.native" :class="reader.connected ? 'sc-chip-success' : 'sc-chip-warning'" :title="reader.name || reader.error">
          {{ reader.connected ? '● ' + tt('kiosk.tabletReaderOn') : '○ ' + tt('kiosk.tabletReaderOff') }}
        </span>
        <span v-else :class="online ? 'sc-chip-success' : 'sc-chip-warning'">
          {{ online ? '● ' + tt('attendance.readerOnline') : '○ ' + tt('attendance.readerOffline') }}
        </span>
        <span v-if="cardSession" class="sc-chip-info" :title="tt('kiosk.onDutyHint')">👤 {{ tt('kiosk.onDuty', { name: user.full_name }) }}</span>
        <button class="sc-btn-secondary h-9" @click="exitKiosk">{{ lock?.pin ? '🔒 ' : '' }}{{ tt('kiosk.exit') }}</button>
        <!-- With a PIN set, the account menu (sign out, profile) waits until after leaving.
             A card session has no account screens to offer: only the language. -->
        <LanguageToggle v-if="lock?.pin || cardSession" />
        <AccountMenu v-else />
      </div>
    </header>

    <div v-if="reader.native && tablet?.canManage"
         class="bg-sky-50 text-sky-900 px-4 sm:px-6 py-2 text-[13px] border-b border-sc-n200 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="flex-1 min-w-0">💳 {{ tt(tablet.approved ? 'kiosk.cardSignInIsOn' : 'kiosk.cardSignInIsOff') }}</span>
      <button class="h-8 px-3 rounded-md text-[13px] font-medium shrink-0"
              :class="tablet.approved ? 'bg-white border border-sky-300' : 'bg-sky-700 text-white'"
              :disabled="tabletBusy" @click="setTablet(!tablet.approved)">
        {{ tt(tablet.approved ? 'kiosk.cardSignInTurnOff' : 'kiosk.cardSignInTurnOn') }}
      </button>
    </div>


    <div v-if="!readerUp && !noDevice" class="bg-sc-honey-100 text-sc-warning-700 px-4 sm:px-6 py-2 text-[13px] border-b border-sc-n200">
      {{ reader.native ? tt('kiosk.tabletReaderDown') : tt('kiosk.readerDown') }}
      <span v-if="reader.native && reader.error" class="block text-[12px] opacity-80">{{ reader.error }}</span>
    </div>

    <!-- Messages: above every pop-up, at full strength, at the top of the screen -->
    <div class="fixed top-3 inset-x-3 z-[80] flex flex-col items-center gap-2 pointer-events-none">
      <!-- No internet: stays up until it is back, so nobody thinks taps are going through -->
      <div v-if="offline" class="rounded-full shadow-lg px-5 py-2.5 bg-sc-warning-700 text-white text-[15px] font-medium text-center max-w-xl"
           role="status" aria-live="polite">
        📡 {{ tt('kiosk.offlineSaving') }}
        <span v-if="savedTaps.length" class="ml-1 inline-block bg-white/25 rounded-full px-2 tnum">{{ tt('kiosk.savedCount', { n: savedTaps.length }) }}</span>
      </div>
      <div v-else-if="savedTaps.length" class="rounded-full shadow-lg px-5 py-2.5 bg-white text-sc-n900 text-[14px] font-medium border border-sc-n200" role="status">
        ⟳ {{ tt(sendingSaved ? 'kiosk.sendingSaved' : 'kiosk.savedWaiting', { n: savedTaps.length }) }}
      </div>
      <div v-if="tapsPending" class="sc-card shadow-lg px-5 py-3 font-medium text-sc-n900 bg-white" aria-live="polite">
        💳 {{ tt('kiosk.readingCard') }}
      </div>
      <div v-if="toast" class="sc-card shadow-lg p-3 font-medium flex items-start gap-3 max-w-xl w-full pointer-events-auto"
           role="status"
           :class="toast.tone==='fever' ? 'border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700'
                 : toast.tone==='err' ? 'border-sc-danger-700 bg-white text-sc-danger-700' : 'border-sc-success-700 bg-[#E8F5EF] text-sc-success-700'">
        <span class="flex-1">{{ toast.msg }}</span>
        <button class="shrink-0 opacity-70 hover:opacity-100 px-1" :aria-label="tt('common.close')" @click="toast = null">✕</button>
      </div>
    </div>

    <main class="flex-1 p-4 sm:p-6 space-y-4 min-w-0">
      <div class="flex flex-wrap items-center gap-2 sm:gap-3 tnum text-[13px]">
        <span class="sc-chip-success">{{ tt('kiosk.countIn', { n: counts.in }) }}</span>
        <span class="sc-chip-warning">{{ tt('kiosk.countNeedTemp', { n: counts.need }) }}</span>
        <span class="sc-chip-neutral">{{ tt('kiosk.countNotIn', { n: counts.notIn }) }}</span>
        <span class="sc-chip-info">{{ tt('kiosk.countOut', { n: counts.out }) }}</span>
        <span v-if="counts.waiting" class="sc-chip-warning">{{ tt('kiosk.countWaiting', { n: counts.waiting }) }}</span>
        <span v-if="counts.returning" class="sc-chip-warning">{{ tt('reentry.countReturning', { n: counts.returning }) }}</span>
        <div class="ml-auto flex items-center gap-1" role="group" :aria-label="tt('kiosk.zoom')">
          <button type="button" class="sc-btn-secondary h-9 w-10 text-lg" :disabled="zoom <= ZOOM_MIN"
                  :aria-label="tt('kiosk.zoomOut')" @click="setZoom(zoom - 0.1)">−</button>
          <button type="button" class="sc-btn-ghost h-9 px-2 tnum min-w-[3.5rem]" :title="tt('kiosk.zoomReset')"
                  @click="setZoom(1)">{{ Math.round(zoom * 100) }}%</button>
          <button type="button" class="sc-btn-secondary h-9 w-10 text-lg" :disabled="zoom >= ZOOM_MAX"
                  :aria-label="tt('kiosk.zoomIn')" @click="setZoom(zoom + 0.1)">+</button>
        </div>
      </div>

      <!-- One rosette per class side by side, or a single big one when focused -->
      <!-- Pinching here zooms only the honeycomb. "safe center" keeps a zoomed rosette wider
           than the screen scrollable from its left edge instead of cut off. -->
      <div class="flex flex-wrap items-start gap-x-6 gap-y-8 overflow-x-auto pb-2"
           style="justify-content: safe center; touch-action: pan-x pan-y"
           @touchstart="pinchStart" @touchmove="pinchMove" @touchend="pinchEnd" @touchcancel="pinchEnd">
        <HoneycombClass v-for="g in shownGroups" :key="g.key"
          :group="g" :cell="cellSize" :scale="zoom" :busy="batchBusy"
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
              <option v-for="c in (board || []).filter(c=>c.nfc_uid)" :key="'c'+c.id" :value="c.nfc_uid">{{ c.nickname }} — {{ c.nfc_uid }}</option>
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
      <div class="sc-card sc-modal p-4 sm:p-6 w-full max-w-md space-y-4">
        <!-- A big photo, so the teacher sees at a glance it is the right child -->
        <div class="flex items-center gap-4">
          <ChildAvatar :name="selected.nickname" :file-id="selected.photo_file_id" :size="104" class="shrink-0" />
          <div class="min-w-0">
            <h2 class="text-xl font-semibold">{{ selected.nickname }}</h2>
            <p v-if="selected.name !== selected.nickname" class="text-[12px] text-sc-n400">{{ selected.name }}</p>
            <p class="sc-hint">{{ selected.classroom }} · {{ stateWord[selected.state] }}</p>
          </div>
        </div>
        <p v-if="statusNote" class="sc-chip-info w-full justify-start text-[13px]" role="status">↻ {{ statusNote }}</p>
        <p v-if="selected.allergies" class="sc-chip-danger w-full justify-start">⚠ {{ tt('children.allergyWarning') }} {{ selected.allergies }}</p>

        <template v-if="selected.state==='NOT_IN' || selected.state==='ABSENT'">
          <div>
            <label class="sc-label" for="tp">{{ tt('kiosk.temperatureC') }}</label>
            <input id="tp" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6"
                   :class="tempWrong(temp) && 'border-sc-danger-700'" :aria-invalid="tempWrong(temp)" />
            <p v-if="tempWrong(temp)" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ tt('kiosk.tempRange') }}</p>
            <p v-else class="sc-hint mt-1">{{ tt('kiosk.tempRequired') }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="sc-btn-primary flex-1 h-12" :disabled="busy || !tempValid(temp)" @click="checkIn">{{ tt('attendance.checkIn') }}</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('sick')">{{ tt('kiosk.absentSick') }}</button>
            <button class="sc-btn-secondary" :disabled="busy" @click="markAbsent('leave')">{{ tt('kiosk.leave') }}</button>
          </div>
        </template>

        <template v-else-if="selected.state==='NEED_TEMP' && !isWaiting(selected)">
          <div>
            <label class="sc-label" for="tp2">{{ tt('kiosk.temperatureC') }}</label>
            <input id="tp2" v-model="temp" inputmode="decimal" class="sc-input text-2xl h-14 tnum" placeholder="36.6"
                   :class="tempWrong(temp) && 'border-sc-danger-700'" :aria-invalid="tempWrong(temp)" />
            <p v-if="tempWrong(temp)" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ tt('kiosk.tempRange') }}</p>
          </div>
          <button class="sc-btn-primary w-full h-12" :disabled="busy || !tempValid(temp)" @click="addTemp">{{ tt('kiosk.saveTemp') }}</button>
        </template>

        <template v-else-if="selected.state==='IN' || isWaiting(selected)">
          <p v-if="isWaiting(selected)" class="sc-chip-warning w-full justify-start text-[13px]">
            {{ tt('kiosk.tappedToGoHome', { name: selected.nickname }) }}
          </p>
          <ul v-if="selected.reentries?.length" class="text-[12px] text-sc-n500 space-y-0.5">
            <li v-for="(r, i) in selected.reentries" :key="i">
              ↩ {{ tt('reentry.wentOut', { out: hm(r.left_at), back: hm(r.returned_at) }) }} · {{ reentryReasonLabel(tt, r.reason, r.reason_note) }}
            </li>
          </ul>
          <div v-if="selected.state==='NEED_TEMP'" class="rounded-md border border-sc-warning-700 bg-sc-honey-50 p-2 space-y-2">
            <p class="text-[13px] text-sc-warning-700">🌡 {{ tt('noTemp.kiosk') }}</p>
            <div class="flex gap-2">
              <input v-model="temp" inputmode="decimal" class="sc-input h-9 w-24 tnum" placeholder="36.6" :aria-label="tt('kiosk.temperatureC')"
                     :class="tempWrong(temp) && 'border-sc-danger-700'" :aria-invalid="tempWrong(temp)" />
              <button class="sc-btn-secondary h-9" :disabled="busy || !tempValid(temp)" @click="saveTempBeforeLeaving">{{ tt('common.save') }}</button>
            </div>
            <p v-if="tempWrong(temp)" class="text-[13px] text-sc-danger-700">⚠ {{ tt('kiosk.tempRange') }}</p>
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
            time: hm(selected.check_out_at), who: selected.picked_up_by }) }}</p>

          <!-- Back from a clinic appointment, lunch with a parent: let them in again, with a reason -->
          <p v-if="isReturning(selected)" class="sc-chip-warning w-full justify-start text-[13px]">
            {{ tt('reentry.tappedToReturn', { name: selected.nickname }) }}
          </p>
          <p v-else-if="selected.state === 'OUT' && !reentry?.enabled" class="sc-hint">{{ tt('reentry.switchedOff') }}</p>
          <ReentryForm v-if="selected.state === 'OUT' && reentry?.enabled" :key="selected.id"
                       :child="selected" :reasons="reentry.reasons"
                       @done="backIn" @error="(m) => say(m, 'err')" />
        </template>

        <button class="sc-btn-secondary w-full" @click="closeChild">{{ tt('common.close') }}</button>
      </div>
    </div>
  
    <!-- A fever: the teacher decides, over anything else on screen -->
    <FeverDecision v-if="feverChild" :key="feverChild.attendance_id" :child="feverChild" @done="feverDone" @later="feverLater" />

    <!-- Leaving the check-in screen -->
    <div v-if="exitOpen" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-[70]" @click.self="exitOpen = false">
      <form class="sc-card sc-modal p-5 w-full max-w-xs space-y-3" @submit.prevent="submitExit">
        <h2 class="text-lg font-semibold">🔒 {{ tt('kiosk.exitTitle') }}</h2>
        <p class="sc-hint">{{ tt('kiosk.exitHint') }}</p>
        <input v-model="exitPin" type="password" inputmode="numeric" autocomplete="off" maxlength="8"
               class="sc-input h-14 text-3xl tracking-[0.4em] text-center tnum" :aria-label="tt('kiosk.exitPin')" autofocus />
        <p v-if="exitErr" class="text-[13px] text-sc-danger-700">⚠ {{ exitErr }}</p>
        <div class="flex gap-2">
          <button type="button" class="sc-btn-secondary flex-1 h-11" @click="exitOpen = false">{{ tt('common.cancel') }}</button>
          <button type="submit" class="sc-btn-primary flex-1 h-11" :disabled="exitBusy || exitPin.length < 4">{{ tt('kiosk.exit') }}</button>
        </div>
      </form>
    </div>

    <!-- A card tapped on the tablet's reader that still needs a temperature -->
    <div v-if="tapCurrent && !queueCurrent" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50">
      <div class="sc-card sc-modal p-4 sm:p-6 w-full max-w-sm">
        <div class="flex items-center gap-4 mb-2">
          <ChildAvatar v-if="tapCurrent.kind === 'child'" :name="tapCurrent.name" :file-id="photoOf(tapCurrent.childId)" :size="104" class="shrink-0" />
          <div class="min-w-0 flex-1">
            <h2 class="text-xl font-semibold">{{ tt('kiosk.temperatureFor', { name: tapCurrent.name }) }}</h2>
            <span v-if="tapTemps.length > 1" class="text-[13px] text-sc-n500 tnum">+{{ tapTemps.length - 1 }}</span>
          </div>
        </div>
        <p v-if="tapCurrent.allergies" class="sc-chip-danger mb-2">⚠ {{ tapCurrent.allergies }}</p>
        <p class="sc-hint mb-3">{{ tt('kiosk.tempPadHint') }}</p>
        <TempPad v-model="tapTemp" />
        <div class="flex gap-2 mt-4">
          <button class="sc-btn-primary flex-1 h-14 text-lg" :disabled="busy || !tempValid(tapTemp)" @click="saveTapTemp">
            {{ tt('common.save') }}
          </button>
          <button class="sc-btn-secondary h-14" :disabled="busy" @click="nextTapTemp">{{ tt('kiosk.tempLater') }}</button>
        </div>
      </div>
    </div>

    <!-- After a one-tap class register: take each child's temperature in turn -->
    <div v-if="queueCurrent" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50">
      <div class="sc-card sc-modal p-4 sm:p-6 w-full max-w-sm">
        <div class="flex items-center gap-4 mb-2">
          <ChildAvatar :name="queueCurrent.child.nickname" :file-id="queueCurrent.child.photo_file_id" :size="104" class="shrink-0" />
          <div class="min-w-0 flex-1">
            <h2 class="text-lg font-semibold">{{ tt('kiosk.temperatureFor', { name: queueCurrent.child.nickname }) }}</h2>
            <span class="text-[13px] text-sc-n500 tnum">{{ tempIdx + 1 }}/{{ tempQueue.length }}</span>
          </div>
        </div>
        <p v-if="queueCurrent.child.allergies" class="sc-chip-danger mb-2">⚠ {{ queueCurrent.child.allergies }}</p>
        <p class="sc-hint mb-3">{{ tt('kiosk.queueHint') }}</p>

        <label class="sc-label" for="qt">{{ tt('kiosk.temperatureC') }}</label>
        <input id="qt" v-model="queueTemp" inputmode="decimal" placeholder="36.6"
               class="sc-input text-2xl h-14 tnum" :class="tempWrong(queueTemp) && 'border-sc-danger-700'"
               :aria-invalid="tempWrong(queueTemp)" @keyup.enter="saveQueueTemp" />
        <p v-if="tempWrong(queueTemp)" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ tt('kiosk.tempRange') }}</p>

        <div class="flex gap-2 mt-4">
          <button class="sc-btn-primary flex-1 h-12" :disabled="busy || !tempValid(queueTemp)" @click="saveQueueTemp">
            {{ tempIdx + 1 < tempQueue.length ? tt('kiosk.saveAndNext') : tt('common.save') }}
          </button>
          <button class="sc-btn-secondary h-12" :disabled="busy" @click="nextInQueue">{{ tt('kiosk.skip') }}</button>
        </div>
        <button class="sc-btn-ghost w-full mt-2 h-9 text-[13px]" @click="closeQueue">{{ tt('kiosk.finishLater') }}</button>
      </div>
    </div>
</div>
</template>

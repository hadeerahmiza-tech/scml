<script setup>
definePageMeta({ title: 'nav.careLog' })
const { t: tt, dateLocale } = useLang()
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const isTeacher = computed(() => user.value?.role === 'TEACHER')
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: myClassIds } = await useFetch('/api/staff/my-classes')
const room = ref('')

const boardQuery = computed(() => {
  if (room.value) return { classroomId: room.value }
  if (isTeacher.value && myClassIds.value?.length) return { classroomIds: myClassIds.value.join(',') }
  return {}
})
const { data: board } = await useFetch('/api/staff/board', { query: boardQuery })
// The roll for the chosen class (teachers are scoped to their own classrooms server-side),
// narrowed below to who checked in on the day being logged.
const { data: roster } = await useFetch('/api/admin/children', { query: computed(() => ({ classroomId: room.value || undefined })) })
const { data: logs, refresh } = await useFetch('/api/staff/care', { query: computed(() => ({ classroomId: room.value || undefined })) })

const teacherRooms = computed(() => {
  if (!isTeacher.value || !myClassIds.value?.length) return null
  return (rooms.value || []).filter(r => myClassIds.value.includes(r.id))
})

const picked = ref([])
const lastBatch = ref(null)
const busy = ref(false)
const msg = ref('')
const msgErr = ref(false)
const meal = reactive({ slot: 'LUNCH', intake: {} })
const showMeal = ref(false)
const detail = ref('')

// A teacher mid-nappy-change cannot stop to type. So the time is a field: it starts at
// "now" and, until somebody touches it, nothing is sent and the server stamps the moment
// the request lands. Backdating is capped at a week; the future is never allowed.
const BACKDATE_DAYS = 7
function localInput(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
// Filled in on the client: the server's clock and timezone are not the teacher's.
const at = ref('')
onMounted(() => { if (!at.value) at.value = localInput() })
const atTouched = ref(false)
const atMin = computed(() => localInput(new Date(Date.now() - BACKDATE_DAYS * 86400 * 1000)))
const atMax = computed(() => localInput())
const backdating = computed(() => {
  if (!atTouched.value || !at.value) return false
  const ms = new Date(at.value).getTime()
  return !Number.isNaN(ms) && Date.now() - ms > 5 * 60 * 1000
})
function resetAt() { at.value = localInput(); atTouched.value = false }

// Care is only logged for a child who checked in on the day it happened — which, when
// backdating, may be a day they have long since gone home from. Still in now gets a tag.
const atDay = computed(() => (at.value || localInput()).slice(0, 10))
const { data: dayIds } = await useFetch('/api/staff/present', { query: computed(() => ({ date: atDay.value })) })
// Children in without a temperature are flagged; the teacher can take it right here.
const noTempIds = ref(new Set())
const inNowIds = computed(() => new Set((board.value || []).filter(c => c.state === 'IN' || c.state === 'NEED_TEMP').map(c => c.id)))
const pool = computed(() => {
  const ids = new Set(dayIds.value || [])
  return (roster.value || []).filter(c => ids.has(c.id)).sort((a, b) => a.full_name.localeCompare(b.full_name))
})
// Changing the day can drop a child out of the list; they must not stay ticked unseen.
watch(pool, (p) => { const ok = new Set(p.map(c => c.id)); picked.value = picked.value.filter(id => ok.has(id)) })
const allPicked = computed(() => pool.value.length > 0 && picked.value.length === pool.value.length)

function toggle(id) { const i = picked.value.indexOf(id); i === -1 ? picked.value.push(id) : picked.value.splice(i, 1) }
function pickAll() { picked.value = allPicked.value ? [] : pool.value.map(c => c.id) }

const quick = computed(() => [
  { type: 'NAP', label: tt('care.napStart'), icon: '☾' },
  { type: 'NAPPY', label: tt('care.nappy'), icon: '◻' },
  { type: 'TOILET', label: tt('care.toilet'), icon: '◇' },
  { type: 'MILK', label: tt('care.milk'), icon: '◉' },
  { type: 'DRINK', label: tt('care.water'), icon: '○' },
  { type: 'BATH', label: tt('care.bath'), icon: '≋' },
])

async function log(type, extra = {}) {
  if (!picked.value.length) { msg.value = tt('scare.chooseChild'); msgErr.value = true; return }
  busy.value = true; msg.value = ''; msgErr.value = false
  // Untouched time field: say nothing and let the server stamp "now".
  const when = atTouched.value && at.value ? { at: new Date(at.value).toISOString() } : {}
  try {
    const r = await $fetch('/api/staff/care', { method: 'POST', body: { type, childIds: picked.value, detail: detail.value || null, ...when, ...extra } })
    lastBatch.value = { id: r.batch_id, count: r.count, type }
    msg.value = tt('scare.recorded', { what: tt('careType.' + type), n: r.count })
    picked.value = []; detail.value = ''; showMeal.value = false
    resetAt()
    await refresh()
  } catch (e) {
    msg.value = e?.data?.message || tt('scare.couldNotSave')
    msgErr.value = true
  } finally { busy.value = false }
}
async function undo() {
  const r = await $fetch(`/api/staff/care?batchId=${lastBatch.value.id}`, { method: 'DELETE' })
  msg.value = tt('scare.undone', { n: r.removed })
  msgErr.value = false
  lastBatch.value = null
  await refresh()
}
async function removeEntry(id) {
  if (!confirm(tt('scare.deleteConfirm'))) return
  await $fetch(`/api/staff/care?id=${id}`, { method: 'DELETE' })
  await refresh()
}
const intakeWord = computed(() => ({ NONE: tt('care.nothing'), SOME: tt('care.some'), MOST: tt('care.most'), ALL: tt('care.allOfIt') }))
const typeIcon = { MEAL:'🍽', NAP:'☾', NAPPY:'◻', TOILET:'◇', MILK:'◉', DRINK:'○', BATH:'≋', MEDICATION:'✚' }
const t = (x) => new Date(x).toLocaleTimeString(dateLocale.value, { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kuala_Lumpur' })
</script>

<template>
  <div class="space-y-4">
    <h1 class="text-xl font-semibold">{{ tt('nav.careLog') }}</h1>
    <p class="sc-hint">{{ tt('care.sub') }}</p>

    <div v-if="msg" class="sc-card p-3 flex items-center gap-3"
         :class="msgErr ? 'border-sc-danger-700 bg-[#FCEAE7]' : 'border-sc-success-700 bg-[#E8F5EF]'">
      <span class="font-medium" :class="msgErr ? 'text-sc-danger-700' : 'text-sc-success-700'">{{ msg }}</span>
      <button v-if="lastBatch && !msgErr" class="sc-btn-secondary h-8 ml-auto" @click="undo">{{ tt('care.undo') }}</button>
    </div>

    <section class="sc-card p-4">
      <div class="flex items-center gap-2 mb-1 flex-wrap">
        <h2 class="font-semibold">{{ tt('care.who') }}</h2>
        <select v-model="room" class="sc-input h-9 w-48">
          <option value="">{{ isTeacher ? tt('care.myClasses') : tt('common.allClassrooms') }}</option>
          <ClassOptions :rooms="teacherRooms || rooms" />
        </select>
        <span class="sc-chip-neutral">{{ picked.length }} {{ tt('care.selected') }}</span>
        <button class="sc-btn-ghost h-8 ml-auto" @click="pickAll">{{ allPicked ? tt('care.clear') : tt('care.selectEveryone') }}</button>
      </div>
      <p class="sc-hint mb-3">{{ tt('care.anyChildHint') }}</p>
      <!-- Only for the children picked, or the class chosen — not every class before one is chosen -->
      <NoTempBanner :date="atDay" :classroom-id="room" class="mb-3"
                    :child-ids="picked.length ? picked : null" :show="!!room || picked.length > 0"
                    @update:ids="noTempIds = $event" />
      <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill,minmax(150px,1fr))">
        <button v-for="c in pool" :key="c.id" class="border rounded-md p-2 text-left transition-colors"
          :class="picked.includes(c.id) ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'"
          @click="toggle(c.id)">
          <div class="flex items-center gap-2">
            <ChildAvatar :name="c.nickname || c.full_name" :file-id="c.photo_file_id" :size="32" />
            <div class="min-w-0">
              <div class="text-[13px] font-medium truncate">{{ c.nickname || c.full_name }}</div>
              <div class="text-[11px] text-sc-n500 truncate">{{ c.classroom?.name }}</div>
            </div>
          </div>
          <div class="flex flex-wrap gap-1 mt-1">
            <span v-if="inNowIds.has(c.id)" class="sc-chip-neutral text-sc-success-700">{{ tt('care.inNow') }}</span>
            <span v-if="noTempIds.has(c.id)" class="sc-chip-warning">🌡 {{ tt('noTemp.short') }}</span>
            <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
          </div>
        </button>
      </div>
      <p v-if="!pool.length" class="text-sc-n500 text-[13px] py-4 text-center">{{ tt('care.nobodyIn') }}</p>
    </section>

    <section class="sc-card p-4 space-y-3">
      <h2 class="font-semibold">{{ tt('care.whatHappened') }}</h2>
      <input v-model="detail" class="sc-input" :placeholder="tt('care.detailPlaceholder')" />
      <div class="flex flex-wrap items-end gap-2">
        <div>
          <label class="sc-label" for="at">{{ tt('care.whenHappened') }}</label>
          <input id="at" v-model="at" type="datetime-local" class="sc-input w-60 tnum"
                 :min="atMin" :max="atMax" @input="atTouched = true" />
        </div>
        <button class="sc-btn-ghost h-9" :disabled="!atTouched" @click="resetAt">{{ tt('care.resetToNow') }}</button>
        <span v-if="backdating" class="sc-chip-honey">↺ {{ tt('care.backdating') }}</span>
        <span v-else class="sc-chip-neutral">{{ tt('care.nowLabel') }}</span>
      </div>
      <p class="sc-hint">{{ tt('care.whenHint', { n: 7 }) }}</p>
      <div class="flex flex-wrap gap-2">
        <button v-for="q in quick" :key="q.type" class="sc-btn-secondary" :disabled="busy || !picked.length" @click="log(q.type)">
          {{ q.icon }} {{ q.label }}
        </button>
        <button class="sc-btn-primary" :disabled="!picked.length" @click="showMeal = !showMeal">🍽 {{ tt('care.meal') }}…</button>
      </div>

      <div v-if="showMeal" class="border border-sc-n200 rounded-md p-3 space-y-3">
        <div class="flex gap-3 items-end">
          <div>
            <label class="sc-label" for="ms">{{ tt('care.whichMeal') }}</label>
            <select id="ms" v-model="meal.slot" class="sc-input w-48">
              <option value="BREAKFAST">{{ tt('care.breakfast') }}</option><option value="MORNING_SNACK">{{ tt('care.morningSnack') }}</option>
              <option value="LUNCH">{{ tt('care.lunch') }}</option><option value="AFTERNOON_SNACK">{{ tt('care.afternoonSnack') }}</option>
            </select>
          </div>
        </div>
        <div>
          <span class="sc-label">{{ tt('care.howMuch') }}</span>
          <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill,minmax(200px,1fr))">
            <div v-for="id in picked" :key="id" class="flex items-center gap-2">
              <span class="text-[13px] w-24 truncate">{{ pool.find(c=>c.id===id)?.nickname || pool.find(c=>c.id===id)?.full_name }}</span>
              <select v-model="meal.intake[id]" class="sc-input h-8 flex-1">
                <option value="ALL">{{ tt('care.allOfIt') }}</option><option value="MOST">{{ tt('care.most') }}</option>
                <option value="SOME">{{ tt('care.some') }}</option><option value="NONE">{{ tt('care.nothing') }}</option>
              </select>
            </div>
          </div>
        </div>
        <button class="sc-btn-primary" :disabled="busy" @click="log('MEAL', { mealSlot: meal.slot, intake: meal.intake, intake_all: 'SOME' })">
          {{ tt('care.saveMeal') }} {{ picked.length }}
        </button>
      </div>
    </section>

    <section class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">{{ tt('care.todayEntries') }}</h2></header>
      <div class="overflow-x-auto"><table class="sc-table">
        <thead><tr><th>{{ tt('common.time') }}</th><th>{{ tt('common.child') }}</th><th>{{ tt('care.whatHappened') }}</th><th>{{ tt('common.notes') }}</th><th v-if="isAdmin"></th></tr></thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td class="tnum text-sc-n500">
              {{ t(l.at) }}
              <span v-if="l.logged_late" class="sc-chip-neutral ml-1 align-middle" :title="tt('care.loggedLateTitle')">↺ {{ tt('care.loggedLate') }}</span>
            </td>
            <td class="font-medium text-sc-n900">{{ l.child }}</td>
            <td>
              <span class="sc-chip-neutral">{{ typeIcon[l.type] }} {{ l.type.toLowerCase() }}</span>
              <span v-if="l.meal_slot" class="sc-chip-honey ml-1">{{ l.meal_slot.replace('_',' ').toLowerCase() }}</span>
            </td>
            <td class="text-sc-n700">
              <span v-if="l.intake">{{ tt('care.ate') }} {{ intakeWord[l.intake] }}</span>
              <span v-if="l.detail"> · {{ l.detail }}</span>
            </td>
            <td v-if="isAdmin" class="text-right">
              <button class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" :title="tt('greetings.delete')" @click="removeEntry(l.id)">✕</button>
            </td>
          </tr>
          <tr v-if="!logs?.length"><td :colspan="isAdmin ? 5 : 4" class="text-center py-8 text-sc-n500">{{ tt('care.nothingYet') }}</td></tr>
        </tbody>
      </table></div>
    </section>
  </div>
</template>

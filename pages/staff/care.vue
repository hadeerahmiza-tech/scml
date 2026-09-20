<script setup>
definePageMeta({ title: 'Care log' })
const { t: tt } = useLang()
const { data: rooms } = await useFetch('/api/admin/classes')
const room = ref('')
const { data: board } = await useFetch('/api/staff/board', { query: computed(() => ({ classroomId: room.value || undefined })) })
const { data: logs, refresh } = await useFetch('/api/staff/care', { query: computed(() => ({ classroomId: room.value || undefined })) })

const picked = ref([])
const lastBatch = ref(null)
const busy = ref(false)
const msg = ref('')
const meal = reactive({ slot: 'LUNCH', intake: {} })
const showMeal = ref(false)
const detail = ref('')

const present = computed(() => (board.value || []).filter(c => c.state === 'IN' || c.state === 'NEED_TEMP'))
const allPicked = computed(() => picked.value.length === present.value.length && present.value.length > 0)

function toggle(id) { const i = picked.value.indexOf(id); i === -1 ? picked.value.push(id) : picked.value.splice(i, 1) }
function pickAll() { picked.value = allPicked.value ? [] : present.value.map(c => c.id) }

const quick = [
  { type: 'NAP', label: 'Nap start', icon: '☾' },
  { type: 'NAPPY', label: 'Nappy change', icon: '◻' },
  { type: 'TOILET', label: 'Toilet', icon: '◇' },
  { type: 'MILK', label: 'Milk', icon: '◉' },
  { type: 'DRINK', label: 'Water', icon: '○' },
  { type: 'BATH', label: 'Bath', icon: '≋' },
]

async function log(type, extra = {}) {
  if (!picked.value.length) { msg.value = 'Choose at least one child first.'; return }
  busy.value = true; msg.value = ''
  try {
    const r = await $fetch('/api/staff/care', { method: 'POST', body: { type, childIds: picked.value, detail: detail.value || null, ...extra } })
    lastBatch.value = { id: r.batch_id, count: r.count, type }
    msg.value = `${type.toLowerCase()} recorded for ${r.count} child(ren).`
    picked.value = []; detail.value = ''; showMeal.value = false
    await refresh()
  } finally { busy.value = false }
}
async function undo() {
  const r = await $fetch(`/api/staff/care?batchId=${lastBatch.value.id}`, { method: 'DELETE' })
  msg.value = `Undone — ${r.removed} entr(ies) removed.`
  lastBatch.value = null
  await refresh()
}
const intakeWord = { NONE: 'none', SOME: 'some', MOST: 'most', ALL: 'all' }
const typeIcon = { MEAL:'🍽', NAP:'☾', NAPPY:'◻', TOILET:'◇', MILK:'◉', DRINK:'○', BATH:'≋', MEDICATION:'✚' }
const t = (x) => new Date(x).toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' })
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ tt('nav.careLog') }}</h1>
      <select v-model="room" class="sc-input w-52 ml-auto">
        <option value="">{{ tt('common.allClassrooms') }}</option>
        <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
      </select>
    </div>
    <p class="sc-hint">Meals, naps, nappies and drinks. Tap the children, then tap what happened — one tap covers the whole class.</p>

    <div v-if="msg" class="sc-card p-3 flex items-center gap-3 border-sc-success-700 bg-[#E8F5EF]">
      <span class="text-sc-success-700 font-medium">{{ msg }}</span>
      <button v-if="lastBatch" class="sc-btn-secondary h-8 ml-auto" @click="undo">Undo</button>
    </div>

    <section class="sc-card p-4">
      <div class="flex items-center gap-2 mb-3">
        <h2 class="font-semibold">Who?</h2>
        <span class="sc-chip-neutral">{{ picked.length }} selected</span>
        <button class="sc-btn-ghost h-8 ml-auto" @click="pickAll">{{ allPicked ? 'Clear' : 'Select everyone here' }}</button>
      </div>
      <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill,minmax(150px,1fr))">
        <button v-for="c in present" :key="c.id" class="border rounded-md p-2 text-left transition-colors"
          :class="picked.includes(c.id) ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'"
          @click="toggle(c.id)">
          <div class="flex items-center gap-2">
            <ChildAvatar :name="c.nickname" :file-id="c.photo_file_id" :size="32" />
            <div class="min-w-0">
              <div class="text-[13px] font-medium truncate">{{ c.nickname }}</div>
              <div class="text-[11px] text-sc-n500 truncate">{{ c.classroom }}</div>
            </div>
          </div>
          <span v-if="c.allergies" class="sc-chip-danger mt-1">⚠ {{ c.allergies }}</span>
        </button>
      </div>
      <p v-if="!present.length" class="text-sc-n500 text-[13px] py-4 text-center">No children are checked in right now.</p>
    </section>

    <section class="sc-card p-4 space-y-3">
      <h2 class="font-semibold">What happened?</h2>
      <input v-model="detail" class="sc-input" placeholder="Optional note — applies to everyone selected" />
      <div class="flex flex-wrap gap-2">
        <button v-for="q in quick" :key="q.type" class="sc-btn-secondary" :disabled="busy || !picked.length" @click="log(q.type)">
          {{ q.icon }} {{ q.label }}
        </button>
        <button class="sc-btn-primary" :disabled="!picked.length" @click="showMeal = !showMeal">🍽 Meal…</button>
      </div>

      <div v-if="showMeal" class="border border-sc-n200 rounded-md p-3 space-y-3">
        <div class="flex gap-3 items-end">
          <div>
            <label class="sc-label" for="ms">Which meal</label>
            <select id="ms" v-model="meal.slot" class="sc-input w-48">
              <option value="BREAKFAST">Breakfast</option><option value="MORNING_SNACK">Morning snack</option>
              <option value="LUNCH">Lunch</option><option value="AFTERNOON_SNACK">Afternoon snack</option>
            </select>
          </div>
        </div>
        <div>
          <span class="sc-label">How much did each child eat?</span>
          <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill,minmax(200px,1fr))">
            <div v-for="id in picked" :key="id" class="flex items-center gap-2">
              <span class="text-[13px] w-24 truncate">{{ present.find(c=>c.id===id)?.nickname }}</span>
              <select v-model="meal.intake[id]" class="sc-input h-8 flex-1">
                <option value="ALL">All of it</option><option value="MOST">Most</option>
                <option value="SOME">Some</option><option value="NONE">None</option>
              </select>
            </div>
          </div>
        </div>
        <button class="sc-btn-primary" :disabled="busy" @click="log('MEAL', { mealSlot: meal.slot, intake: meal.intake, intake_all: 'SOME' })">
          Save meal for {{ picked.length }} child(ren)
        </button>
      </div>
    </section>

    <section class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">Today's entries</h2></header>
      <table class="sc-table">
        <thead><tr><th>Time</th><th>Child</th><th>What</th><th>Detail</th></tr></thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td class="tnum text-sc-n500">{{ t(l.at) }}</td>
            <td class="font-medium text-sc-n900">{{ l.child }}</td>
            <td>
              <span class="sc-chip-neutral">{{ typeIcon[l.type] }} {{ l.type.toLowerCase() }}</span>
              <span v-if="l.meal_slot" class="sc-chip-honey ml-1">{{ l.meal_slot.replace('_',' ').toLowerCase() }}</span>
            </td>
            <td class="text-sc-n700">
              <span v-if="l.intake">ate {{ intakeWord[l.intake] }}</span>
              <span v-if="l.detail"> · {{ l.detail }}</span>
            </td>
          </tr>
          <tr v-if="!logs?.length"><td colspan="4" class="text-center py-8 text-sc-n500">Nothing logged today yet.</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

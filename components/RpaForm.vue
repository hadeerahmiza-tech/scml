<script setup>
/**
 * The teacher's RPA (Rancangan Pelaksanaan Aktiviti). Staff only — parents never see it.
 *
 *  - kind "activity": written after, for an activity already recorded. Day, date, title,
 *    learning areas and the number of children come from the activity.
 *  - kind "plan": one RPA by its own id. While it waits for its activity (written ahead) the
 *    teacher sets its class, day, title and learning areas here; once the activity is
 *    recorded from it, the page moves to the activity's RPA.
 *  - kind "new": writing one ahead.
 * An admin marks it reviewed.
 */
const props = defineProps({
  kind: { type: String, required: true },
  id: { type: [String, Number], default: null },
})
const router = useRouter()
const route = useRoute()
const { t, dateLocale, locale } = useLang()

const base = props.kind === 'activity' ? `/api/staff/activities/${props.id}/rpa` : `/api/staff/rpa/${props.id}`
const { data, error } = props.kind === 'new'
  ? { data: ref({ activity: null, linked: false, plan: null, canReview: false }), error: ref(null) }
  : await useFetch(base)
// An RPA written ahead that has since been recorded lives at its activity.
if (props.kind === 'plan' && data.value?.linked) await navigateTo(`/staff/rpa/${data.value.activity.id}`, { replace: true })

const ahead = computed(() => props.kind === 'new' || (props.kind === 'plan' && !data.value?.linked))
const { data: rooms } = ahead.value ? await useFetch('/api/admin/classes') : { data: ref([]) }
const { data: domainList } = ahead.value ? await useFetch('/api/staff/domains') : { data: ref([]) }

// Shown in the order of the paper form.
const FIELDS = [
  { key: 'age_group', rows: 0 },
  { key: 'theme', rows: 0 },
  { key: 'prior_knowledge', rows: 3 },
  { key: 'objectives', rows: 4 },
  { key: 'materials', rows: 2 },
  { key: 'space', rows: 2 },
  { key: 'steps', rows: 7 },
  { key: 'observation_notes', rows: 4 },
  { key: 'reflection', rows: 4 },
]
const todayMY = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
const f = reactive(Object.fromEntries(FIELDS.map((x) => [x.key, ''])))
// The heading of an RPA written ahead: its class, day, title and learning areas.
const h = reactive({ classroomId: '', date: '', title: '', domainIds: [] })
const saved = ref('')
const snapshot = () => JSON.stringify([f, ahead.value ? h : null])
// Objektif starts written: the opening line and a bullet, so the teacher only fills in.
const objectivesStart = () => t('rpa.objectivesStart')
function load(d) {
  for (const x of FIELDS) f[x.key] = d?.plan?.[x.key] || ''
  if (!f.objectives) f.objectives = objectivesStart()
  const a = d?.activity
  Object.assign(h, a
    ? { classroomId: a.classroom_id || '', date: String(a.date).slice(0, 10), title: a.title || '', domainIds: a.domains.map((x) => x.id) }
    : { classroomId: route.query.classroomId || '', date: route.query.date || todayMY(), title: '', domainIds: [] })
  saved.value = snapshot()
}
/** Objektif with empty bullets dropped; nothing at all if only the opening line is left. */
function objectivesToSave(v) {
  const kept = v.split('\n').filter((l) => !/^\s*[•*-]\s*$/.test(l)).join('\n').trim()
  return kept === objectivesStart().split('\n')[0].trim() ? '' : kept
}

/**
 * Enter in Objektif carries the bullet on: after a bullet line (or the opening line ending
 * in ":") it starts the next "• ". Enter on an empty bullet ends the list instead.
 */
function bulletEnter(e) {
  const el = e.target
  const v = f.objectives
  const pos = el.selectionStart
  const lineStart = v.lastIndexOf('\n', pos - 1) + 1
  const line = v.slice(lineStart, pos)
  const onBullet = /^\s*[•*-]\s/.test(line) || /^\s*[•*-]$/.test(line)
  if (!onBullet && !line.trim().endsWith(':')) return
  e.preventDefault()
  let next, cursor
  if (/^\s*[•*-]\s*$/.test(line)) {
    next = v.slice(0, lineStart) + v.slice(el.selectionEnd)
    cursor = lineStart
  } else {
    next = v.slice(0, pos) + '\n• ' + v.slice(el.selectionEnd)
    cursor = pos + 3
  }
  f.objectives = next
  nextTick(() => el.setSelectionRange(cursor, cursor))
}
watch(data, load, { immediate: true })
const dirty = computed(() => snapshot() !== saved.value)
const canSave = computed(() => dirty.value && (!ahead.value || (h.classroomId && h.date && h.title.trim())))

function toggleDomain(id) {
  const i = h.domainIds.indexOf(id)
  i === -1 ? h.domainIds.push(id) : h.domainIds.splice(i, 1)
}

const busy = ref(false); const ok = ref(''); const err = ref('')
async function save() {
  busy.value = true; err.value = ''; ok.value = ''
  const body = { ...f, objectives: objectivesToSave(f.objectives), ...(ahead.value ? h : {}) }
  try {
    if (props.kind === 'new') {
      const r = await $fetch('/api/staff/rpa', { method: 'POST', body })
      saved.value = snapshot()
      await navigateTo(`/staff/rpa/plan/${r.plan.id}?saved=1`, { replace: true })
      return
    }
    const r = await $fetch(base, { method: 'PUT', body })
    data.value = r; load(r)
    ok.value = r.reviewCleared ? t('rpa.savedReviewCleared') : t('people.saved')
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = false }
}
if (route.query.saved) ok.value = t('people.saved')

async function review(reviewed) {
  busy.value = true; err.value = ''; ok.value = ''
  const url = props.kind === 'activity' ? `/api/staff/activities/${props.id}/rpa-review` : `/api/staff/rpa/${props.id}/review`
  try {
    const r = await $fetch(url, { method: 'POST', body: { reviewed } })
    data.value = r
    ok.value = reviewed ? t('rpa.markedReviewed') : t('rpa.reviewWithdrawn')
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = false }
}

async function remove() {
  if (!confirm(t('rpa.removeConfirm'))) return
  busy.value = true; err.value = ''
  try {
    await $fetch(`/api/staff/rpa/${props.id}`, { method: 'DELETE' })
    await navigateTo('/staff/rpa')
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = false }
}

const a = computed(() => data.value?.activity)
const day = computed(() => a.value && new Date(a.value.date).toLocaleDateString(dateLocale.value, { weekday: 'long', timeZone: 'UTC' }))
const date = computed(() => a.value && new Date(a.value.date).toLocaleDateString(dateLocale.value, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }))
const domains = computed(() => (a.value?.domains || []).map((d) => (locale.value === 'ms' ? d.bm : d.en)).join(', '))
const when = (d) => new Date(d).toLocaleDateString(dateLocale.value, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })
const printUrl = props.kind === 'activity' ? `/staff/rpa/${props.id}/print` : `/staff/rpa/plan/${props.id}/print`

// Leaving with unsaved writing asks first.
onBeforeRouteLeave(() => (dirty.value && !busy.value ? confirm(t('rpa.leaveUnsaved')) : true))
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <NuxtLink :to="kind === 'activity' ? '/staff/activities' : '/staff/rpa'" class="text-[13px] text-sc-orange-700">
      ← {{ kind === 'activity' ? t('nav.activities') : t('rpa.list') }}
    </NuxtLink>
    <p v-if="error" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ error.data?.message || error.message }}</p>

    <template v-if="data && !error">
      <div class="flex items-start gap-3 flex-wrap">
        <div class="min-w-0 flex-1">
          <h1 class="text-xl font-semibold">{{ kind === 'new' ? t('rpa.newTitle') : t('rpa.title') }}</h1>
          <p class="sc-hint">{{ ahead ? t('rpa.aheadHint') : t('rpa.staffOnly') }}</p>
        </div>
        <NuxtLink v-if="kind !== 'new'" :to="printUrl" target="_blank"
                  class="sc-btn-secondary h-9" :class="(!data.plan || dirty) && 'pointer-events-none opacity-50'"
                  :aria-disabled="!data.plan || dirty">🖨 {{ t('rpa.print') }}</NuxtLink>
      </div>

      <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
      <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

      <!-- Written after: from the activity itself -->
      <section v-if="!ahead && a" class="sc-card p-4">
        <dl class="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-[14px]">
          <div><dt class="text-sc-n500 text-[12px]">{{ t('rpa.f.day') }} · {{ t('rpa.f.date') }}</dt><dd class="font-medium">{{ day }}, {{ date }}</dd></div>
          <div><dt class="text-sc-n500 text-[12px]">{{ t('rpa.f.children') }}</dt><dd class="font-medium">{{ t('rpa.nChildren', { n: a.children }) }}</dd></div>
          <div class="sm:col-span-2"><dt class="text-sc-n500 text-[12px]">{{ t('rpa.f.title') }}</dt><dd class="font-medium">{{ a.title }} <span class="text-sc-n500 font-normal">· {{ a.child || a.classroom }}</span></dd></div>
          <div class="sm:col-span-2"><dt class="text-sc-n500 text-[12px]">{{ t('rpa.f.domain') }}</dt><dd class="font-medium">{{ domains || '—' }}</dd></div>
        </dl>
        <p class="sc-hint mt-2">{{ t('rpa.fromActivity') }}</p>
      </section>

      <!-- Written ahead: the teacher sets these, and recording the activity carries them over -->
      <section v-else-if="ahead" class="sc-card p-4 space-y-3">
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="rpa-cl">{{ t('common.classroom') }}</label>
            <select id="rpa-cl" v-model="h.classroomId" class="sc-input">
              <option value="">{{ t('common.chooseOne') }}</option>
              <ClassOptions :rooms="rooms" />
            </select>
          </div>
          <div>
            <label class="sc-label" for="rpa-dt">{{ t('rpa.f.date') }}</label>
            <input id="rpa-dt" v-model="h.date" type="date" class="sc-input" />
          </div>
        </div>
        <div>
          <label class="sc-label" for="rpa-ti">{{ t('rpa.f.title') }}</label>
          <input id="rpa-ti" v-model="h.title" class="sc-input" :placeholder="t('activities.titlePlaceholder')" />
        </div>
        <div>
          <span class="sc-label">{{ t('rpa.f.domain') }}</span>
          <div class="flex flex-wrap gap-2">
            <button v-for="d in domainList" :key="d.id" type="button"
                    class="px-3 py-1.5 rounded-full text-[13px] border transition-colors"
                    :class="h.domainIds.includes(d.id) ? 'bg-sc-honey-100 border-sc-honey text-sc-warning-700 font-medium' : 'border-sc-n300 text-sc-n700'"
                    @click="toggleDomain(d.id)">
              {{ locale === 'ms' ? d.name_bm : d.name_en }}
            </button>
          </div>
        </div>
        <p class="sc-hint">{{ t('rpa.childrenLater') }}</p>
      </section>

      <!-- What the teacher writes -->
      <section class="sc-card p-4 space-y-3">
        <div v-for="x in FIELDS" :key="x.key">
          <label class="sc-label" :for="`rpa-${x.key}`">{{ t('rpa.f.' + x.key) }}</label>
          <input v-if="!x.rows" :id="`rpa-${x.key}`" v-model="f[x.key]" class="sc-input" :placeholder="t('rpa.ph.' + x.key)" />
          <textarea v-else :id="`rpa-${x.key}`" v-model="f[x.key]" :rows="x.rows" class="sc-input h-auto py-2 leading-relaxed"
                    :placeholder="t('rpa.ph.' + x.key)"
                    @keydown.enter.exact="x.key === 'objectives' && bulletEnter($event)" />
        </div>
        <div class="flex items-center gap-3 flex-wrap pt-1">
          <button class="sc-btn-primary" :disabled="busy || !canSave" @click="save">{{ t('common.save') }}</button>
          <span v-if="data.plan?.updated_by" class="sc-hint">{{ t('rpa.lastSaved', { name: data.plan.updated_by, date: when(data.plan.updated_at) }) }}</span>
          <span v-if="data.plan?.reviewed_at && dirty" class="text-[12px] text-sc-warning-700">{{ t('rpa.editClearsReview') }}</span>
        </div>
      </section>

      <!-- Written ahead and saved: record the activity from it, or remove it -->
      <section v-if="kind === 'plan' && !data.linked" class="sc-card p-4 space-y-2">
        <h2 class="font-semibold text-sc-n900">{{ t('rpa.afterTitle') }}</h2>
        <p class="sc-hint">{{ t('rpa.afterHint') }}</p>
        <div class="flex gap-2 flex-wrap">
          <NuxtLink :to="`/staff/activities?new=1&plan=${id}`" class="sc-btn-primary h-9"
                    :class="dirty && 'pointer-events-none opacity-50'" :aria-disabled="dirty">✎ {{ t('rpa.recordNow') }}</NuxtLink>
          <button class="sc-btn-ghost h-9 text-sc-danger-700" :disabled="busy" @click="remove">{{ t('rpa.remove') }}</button>
        </div>
        <p v-if="dirty" class="sc-hint">{{ t('rpa.saveFirstRecord') }}</p>
      </section>

      <!-- Disemak oleh -->
      <section v-if="kind !== 'new'" class="sc-card p-4">
        <h2 class="font-semibold text-sc-n900 mb-1">{{ t('rpa.f.reviewedBy') }}</h2>
        <p v-if="data.plan?.reviewed_at" class="text-[14px] text-sc-success-700">
          ✓ {{ t('rpa.reviewedLine', { name: data.plan.reviewed_by, date: when(data.plan.reviewed_at) }) }}
        </p>
        <p v-else class="text-[14px] text-sc-n500">{{ data.plan ? t('rpa.notReviewed') : t('rpa.nothingToReview') }}</p>
        <div v-if="data.canReview && data.plan" class="mt-3">
          <button v-if="!data.plan.reviewed_at" class="sc-btn-primary h-9" :disabled="busy || dirty" @click="review(true)">✓ {{ t('rpa.markReviewed') }}</button>
          <button v-else class="sc-btn-ghost h-9" :disabled="busy" @click="review(false)">{{ t('rpa.withdrawReview') }}</button>
          <p v-if="dirty && !data.plan.reviewed_at" class="sc-hint mt-1">{{ t('rpa.saveFirst') }}</p>
        </div>
      </section>
    </template>
  </div>
</template>

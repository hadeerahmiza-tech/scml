<script setup>
definePageMeta({ title: 'nav.activities' })
const route = useRoute()
const { t: tt, dateLocale } = useLang()
const { data: settings } = await useFetch('/api/admin/settings').catch(() => ({ data: ref(null) }))
const photosOn = computed(() => settings.value?.photos_enabled !== false)
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: domains } = await useFetch('/api/staff/domains')
const filter = reactive({ classroomId: '', childId: '' })
const { data: acts, refresh } = await useFetch('/api/staff/activities', { query: filter })
const { data: children } = await useFetch('/api/admin/children')
// The list's child filter offers only the class filtered to, and lets go of a child outside it.
const filterChildren = computed(() => (children.value || [])
  .filter((c) => !filter.classroomId || String(c.classroom_id) === String(filter.classroomId)))
watch(() => filter.classroomId, () => {
  if (filter.childId && !filterChildren.value.some((c) => String(c.id) === String(filter.childId))) filter.childId = ''
})

const showForm = ref(route.query.new === '1')
const busy = ref(false); const err = ref(''); const ok = ref('')

const f = reactive({
  scope: 'CLASS', classroomId: '', childId: '', date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }),
  title: '', description: '', startTime: '', endTime: '', domainIds: [],
  participantIds: [], notes: {}, planId: '',
})

// RPAs written ahead and still waiting for their activity. Choosing one fills in the
// activity from it, and saving attaches it ("Start from an RPA written ahead").
const { data: waitingPlans, refresh: refreshPlans } = await useFetch('/api/staff/rpa', { query: { status: 'planned' } })
const planOptions = computed(() => waitingPlans.value?.plans || [])
const planLabel = (p) => `${new Date(p.date).toLocaleDateString(dateLocale.value, { day: 'numeric', month: 'short', timeZone: 'UTC' })} · ${p.title}${p.classroom ? ' — ' + p.classroom : ''}`
function applyPlan() {
  const p = planOptions.value.find((x) => String(x.id) === String(f.planId))
  if (!p) return
  if (f.scope === 'INDIVIDUAL') f.scope = 'CLASS'
  Object.assign(f, {
    classroomId: p.classroom_id || f.classroomId, date: String(p.date).slice(0, 10),
    title: p.title || f.title, domainIds: [...(p.domain_ids || [])],
  })
}
watch(() => f.planId, applyPlan)
if (route.query.plan) {
  showForm.value = true
  if (planOptions.value.some((x) => String(x.id) === String(route.query.plan))) { f.planId = String(route.query.plan); applyPlan() }
}

// Children in without a temperature are flagged; the teacher can take it right here.
const noTempIds = ref(new Set())

// Only children who checked in on the activity's day can take part, whatever the scope.
const { data: presentIds } = await useFetch('/api/staff/present', { query: computed(() => ({ date: f.date })) })
const presentKids = computed(() => {
  const ids = new Set(presentIds.value || [])
  return (children.value || []).filter(c => ids.has(c.id))
})
const classKids = computed(() =>
  presentKids.value.filter(c => (f.scope === 'CLASS' || f.scope === 'MULTI') && String(c.classroom_id) === String(f.classroomId)))

const indivRoom = ref('')
const indivChildren = computed(() => {
  if (!indivRoom.value) return presentKids.value
  return presentKids.value.filter(c => String(c.classroom_id) === String(indivRoom.value))
})

watch(() => [f.classroomId, f.scope, presentIds.value], () => {
  if (f.scope === 'CLASS') f.participantIds = classKids.value.map(c => c.id)
  else if (f.scope === 'MULTI') f.participantIds = []
})

function toggleDomain(id) {
  const i = f.domainIds.indexOf(id)
  i === -1 ? f.domainIds.push(id) : f.domainIds.splice(i, 1)
}
function toggleKid(id) {
  const i = f.participantIds.indexOf(id)
  if (i === -1) f.participantIds.push(id)
  else { f.participantIds.splice(i, 1); (formPhotos.closeups[id] || []).forEach(release); delete formPhotos.closeups[id] }
}

const MAX_PHOTOS = 3
const MAX_CLOSEUPS = 2
const { prepareAll } = useImagePrep()
const upload = reactive({ activityId: null, files: [], busy: false, result: null, prep: '' })
// Close-ups are keyed by child: up to two of each child, on top of the group photos.
const formPhotos = reactive({ files: [], prep: '', closeups: {} })
const later = reactive({ activityId: null, childId: null, busy: false, prep: '' })
const closeupCount = computed(() => Object.values(formPhotos.closeups).reduce((n, fs) => n + fs.length, 0))

/**
 * The host takes at most 4.5 MB in one request — the activity and every photo together —
 * and refuses anything bigger before it reaches us. So the form adds the photos up as they
 * are attached and says when they will not all fit. Saving then sends the activity, its
 * group photos and the close-ups that fit; the rest wait as the next upload, which can only
 * go to that same activity.
 */
const SEND_LIMIT_MB = 4.5
const BUDGET = SEND_LIMIT_MB * 1_000_000 - 100_000    // room for the activity's own fields
const sizeOf = (files) => files.reduce((n, file) => n + file.size, 0)
const mb = (bytes) => (bytes / 1_000_000).toFixed(1)
// Close-ups go only for children taking part, as in save().
const sendableCloseups = computed(() => Object.entries(formPhotos.closeups)
  .filter(([id]) => f.participantIds.includes(Number(id)) || String(f.childId) === id))
const attachedBytes = computed(() =>
  sizeOf(formPhotos.files) + sendableCloseups.value.reduce((n, [, fs]) => n + sizeOf(fs), 0))
const overLimit = computed(() => attachedBytes.value > BUDGET)
const groupTooBig = computed(() => sizeOf(formPhotos.files) > BUDGET)

// Close-ups held back from a save, waiting to go to that activity as the next upload.
const next = ref(null)    // { activityId, title, closeups: [[childId, files]], names, busy }
async function sendNext() {
  if (!next.value) return
  next.value.busy = true; err.value = ''
  try {
    // Several requests if need be, each within the limit; a child's close-ups travel together.
    while (next.value.closeups.length) {
      const batch = []; let room = BUDGET
      for (const entry of next.value.closeups) {
        const size = sizeOf(entry[1])
        if (size <= room || !batch.length) { batch.push(entry); room -= size }
      }
      const fd = new FormData()
      fd.append('activityId', String(next.value.activityId))
      for (const [id, files] of batch) files.forEach((file) => fd.append(`closeup_${id}`, file))
      await $fetch('/api/staff/photos', { method: 'POST', body: fd })
      batch.forEach(([, files]) => files.forEach(release))
      next.value.closeups = next.value.closeups.filter((entry) => !batch.includes(entry))
    }
    ok.value = tt('act.nextUploadDone', { title: next.value.title })
    next.value = null
    await refresh()
  } catch (e) { err.value = e?.data?.message || tt('act.couldNotUpload') }
  finally { if (next.value) next.value.busy = false }
}

async function pickCloseups(childId, e) {
  const room = MAX_CLOSEUPS - (formPhotos.closeups[childId]?.length || 0)
  const chosen = Array.from(e.target.files || []).slice(0, room)
  e.target.value = ''
  if (!chosen.length) return
  formPhotos.prep = tt('activities.uploading')
  const ready = await prepareAll(chosen, (n, total) => { formPhotos.prep = `${n}/${total}` })
  formPhotos.closeups[childId] = [...(formPhotos.closeups[childId] || []), ...ready]
  formPhotos.prep = ''
}
function dropCloseup(childId, i) {
  release(formPhotos.closeups[childId][i])
  formPhotos.closeups[childId].splice(i, 1)
  if (!formPhotos.closeups[childId].length) delete formPhotos.closeups[childId]
}
// A preview URL holds its image in memory until revoked, so each is released when its
// photo is dropped, when the form is reset, and when the page closes.
const previews = new Map()
function preview(file) {
  if (!previews.has(file)) previews.set(file, URL.createObjectURL(file))
  return previews.get(file)
}
function release(file) {
  const url = previews.get(file)
  if (url) { URL.revokeObjectURL(url); previews.delete(file) }
}
function releaseAll() { [...previews.keys()].forEach(release) }
onUnmounted(releaseAll)
// Added after the activity was saved: straight up, one notification for that child's parents.
async function sendLaterCloseups(activityId, childId, e) {
  const chosen = Array.from(e.target.files || []).slice(0, MAX_CLOSEUPS)
  e.target.value = ''
  if (!chosen.length) return
  later.activityId = activityId; later.childId = childId; later.busy = true
  try {
    later.prep = tt('activities.uploading')
    const ready = await prepareAll(chosen, (n, total) => { later.prep = `${n}/${total}` })
    const fd = new FormData()
    fd.append('activityId', String(activityId))
    ready.forEach(f => fd.append(`closeup_${childId}`, f))
    await $fetch('/api/staff/photos', { method: 'POST', body: fd })
    await refresh()
  } catch (e) { err.value = e?.data?.message || tt('act.couldNotUpload') }
  finally { later.busy = false; later.prep = ''; later.activityId = null; later.childId = null }
}

async function pickFiles(e) {
  const chosen = Array.from(e.target.files || []).slice(0, MAX_PHOTOS)
  if (!chosen.length) { upload.files = []; return }
  upload.prep = tt('activities.uploading')
  upload.files = await prepareAll(chosen, (n, total) => { upload.prep = `${n}/${total}` })
  upload.prep = ''
}
async function pickFormPhotos(e) {
  const chosen = Array.from(e.target.files || []).slice(0, MAX_PHOTOS)
  formPhotos.files.forEach(release)
  if (!chosen.length) { formPhotos.files = []; return }
  formPhotos.prep = tt('activities.uploading')
  formPhotos.files = await prepareAll(chosen, (n, total) => { formPhotos.prep = `${n}/${total}` })
  formPhotos.prep = ''
}
async function removePhoto(photoId) {
  if (!confirm(tt('act.removePhotoConfirm'))) return
  await $fetch('/api/staff/photo-delete', { method: 'POST', body: { photoId } })
  await refresh()
}
async function sendPhotos() {
  if (!upload.files.length) return
  if (sizeOf(upload.files) > BUDGET) {
    err.value = tt('act.tooBigNow', { size: mb(sizeOf(upload.files)), limit: SEND_LIMIT_MB })
    return
  }
  upload.busy = true
  try {
    const fd = new FormData()
    fd.append('activityId', upload.activityId)
    upload.files.forEach(f => fd.append('photos', f))
    upload.result = await $fetch('/api/staff/photos', { method: 'POST', body: fd })
    upload.files = []
    await refresh()
  } catch (e) { err.value = e?.data?.message || tt('act.couldNotUpload') }
  finally { upload.busy = false }
}

async function save() {
  err.value = ''; ok.value = ''; busy.value = true
  try {
    // One request carries the activity and every photo that fits, so each parent hears
    // about it once. Close-ups that would take it over the limit are held for the next
    // upload, a child's close-ups staying together.
    const now = [], held = []
    let room = BUDGET - sizeOf(formPhotos.files)
    for (const entry of sendableCloseups.value) {
      const size = sizeOf(entry[1])
      if (size <= room) { now.push(entry); room -= size } else held.push(entry)
    }
    const fd = new FormData()
    fd.append('payload', JSON.stringify(f))
    formPhotos.files.forEach(file => fd.append('photos', file))
    for (const [id, files] of now) files.forEach(file => fd.append(`closeup_${id}`, file))
    const r = await $fetch('/api/staff/activities', { method: 'POST', body: fd })

    ok.value = tt('activities.savedCount', { n: r.participants, p: r.notified })
      + (r.planLinked ? ' ' + tt('rpa.planAttached') : '')
      + (r.uploaded ? ' ' + tt('act.photosUploaded', { n: r.uploaded }) : '')
      + (r.closeups ? ' ' + tt('act.closeupsUploaded', { n: r.closeups }) : '')
    if (held.length) {
      const name = (id) => { const k = presentKids.value.find((c) => String(c.id) === String(id)); return k ? childTopName(k) : '' }
      next.value = { activityId: r.id, title: f.title, closeups: held, names: held.map(([id]) => name(id)), busy: false }
      // Kept for the next upload rather than released with the form.
      held.forEach(([id]) => delete formPhotos.closeups[id])
    }

    Object.assign(f, { title: '', description: '', startTime: '', endTime: '', domainIds: [], notes: {}, planId: '' })
    if (r.planLinked) refreshPlans()
    formPhotos.files = []; formPhotos.closeups = {}; releaseAll()
    showForm.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || tt('act.couldNotSave') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ tt('activities.title') }}</h1>
      <button class="sc-btn-primary ml-auto" @click="showForm = !showForm">
        {{ showForm ? tt('common.close') : '✎ ' + tt('activities.record') }}
      </button>
    </div>

    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <div v-if="next" class="sc-card border-sc-warning-700 bg-sc-honey-100 p-3 space-y-2">
      <p class="text-[13px] text-sc-warning-700 font-medium">⚠ {{ tt('act.nextUploadPrompt', { n: next.closeups.length, title: next.title }) }}</p>
      <p class="text-[13px] text-sc-n700">⭐ {{ next.names.join(', ') }}</p>
      <p class="sc-hint">{{ tt('act.nextUploadStay') }}</p>
      <div class="flex gap-2 flex-wrap">
        <button class="sc-btn-primary h-9" :disabled="next.busy" @click="sendNext">
          {{ next.busy ? tt('activities.uploading') : tt('act.nextUploadSend') }}
        </button>
        <button class="sc-btn-ghost h-9" :disabled="next.busy" @click="next = null">{{ tt('act.nextUploadSkip') }}</button>
      </div>
    </div>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <!-- entry form: whole class, or one specific child -->
    <section v-if="showForm" class="sc-card p-5 space-y-4">
      <div v-if="planOptions.length" class="rounded-md border border-sc-n200 bg-sc-n50 p-3">
        <label class="sc-label" for="fp">📝 {{ tt('rpa.fromPlan') }}</label>
        <select id="fp" v-model="f.planId" class="sc-input">
          <option value="">{{ tt('rpa.fromPlanNone') }}</option>
          <option v-for="p in planOptions" :key="p.id" :value="String(p.id)">{{ planLabel(p) }}</option>
        </select>
        <p class="sc-hint mt-1">{{ tt('rpa.fromPlanHint') }}</p>
      </div>
      <div>
        <span class="sc-label">{{ tt('activities.whoFor') }}</span>
        <div class="flex gap-2 flex-wrap">
          <label class="flex-1 min-w-[180px] flex items-start gap-2 p-3 rounded-md border cursor-pointer"
                 :class="f.scope==='CLASS' ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'">
            <input type="radio" value="CLASS" v-model="f.scope" class="mt-0.5" />
            <span><span class="font-medium text-sc-n900 block">{{ tt('activities.wholeClass') }}</span>
            <span class="sc-hint">{{ tt('activities.wholeClassHint') }}</span></span>
          </label>
          <label class="flex-1 min-w-[180px] flex items-start gap-2 p-3 rounded-md border cursor-pointer"
                 :class="f.scope==='MULTI' ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'">
            <input type="radio" value="MULTI" v-model="f.scope" class="mt-0.5" />
            <span><span class="font-medium text-sc-n900 block">{{ tt('activities.multiChild') }}</span>
            <span class="sc-hint">{{ tt('activities.multiChildHint') }}</span></span>
          </label>
          <label class="flex-1 min-w-[180px] flex items-start gap-2 p-3 rounded-md border cursor-pointer"
                 :class="f.scope==='INDIVIDUAL' ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'">
            <input type="radio" value="INDIVIDUAL" v-model="f.scope" class="mt-0.5" />
            <span><span class="font-medium text-sc-n900 block">{{ tt('activities.oneChild') }}</span>
            <span class="sc-hint">{{ tt('activities.oneChildHint') }}</span></span>
          </label>
        </div>
      </div>

      <div class="grid sm:grid-cols-3 gap-3">
        <div v-if="f.scope==='CLASS' || f.scope==='MULTI'">
          <label class="sc-label" for="cl">{{ tt('common.classroom') }}</label>
          <select id="cl" v-model="f.classroomId" class="sc-input">
            <option value="">{{ tt('common.chooseOne') }}</option>
            <ClassOptions :rooms="rooms" count />
          </select>
        </div>
        <div v-else>
          <label class="sc-label" for="ir">{{ tt('common.classroom') }}</label>
          <select id="ir" v-model="indivRoom" class="sc-input" @change="f.childId = ''">
            <option value="">{{ tt('progress.allClassrooms') }}</option>
            <ClassOptions :rooms="rooms" />
          </select>
        </div>
        <div v-if="f.scope==='INDIVIDUAL'">
          <label class="sc-label" for="ch">{{ tt('common.child') }}</label>
          <select id="ch" v-model="f.childId" class="sc-input">
            <option value="">{{ tt('common.chooseOne') }}</option>
            <option v-for="c in indivChildren" :key="c.id" :value="c.id">{{ c.full_name }} — {{ c.classroom?.name }}{{ noTempIds.has(c.id) ? ' · 🌡 ' + tt('noTemp.short') : '' }}</option>
          </select>
        </div>
        <div><label class="sc-label" for="dt">{{ tt('common.date') }}</label><input id="dt" v-model="f.date" type="date" class="sc-input" /></div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="sc-label" for="st">{{ tt('activities.from') }}</label><input id="st" v-model="f.startTime" type="time" class="sc-input" /></div>
          <div><label class="sc-label" for="et">{{ tt('activities.to') }}</label><input id="et" v-model="f.endTime" type="time" class="sc-input" /></div>
        </div>
      </div>

      <!-- Only once a class (or, for one child, the child or their class) is chosen: before that
           it would name children from classes this activity is not about. -->
      <NoTempBanner :date="f.date" :classroom-id="f.scope === 'INDIVIDUAL' ? indivRoom : f.classroomId"
                    :child-id="f.scope === 'INDIVIDUAL' ? f.childId : ''"
                    :show="f.scope === 'INDIVIDUAL' ? !!(f.childId || indivRoom) : !!f.classroomId"
                    @update:ids="noTempIds = $event" />

      <div>
        <label class="sc-label" for="ti">{{ tt('activities.whatDid') }}</label>
        <input id="ti" v-model="f.title" class="sc-input" :placeholder="tt('activities.titlePlaceholder')" />
      </div>
      <div>
        <label class="sc-label" for="de">{{ tt('activities.notesForParents') }}</label>
        <textarea id="de" v-model="f.description" rows="3" class="sc-input h-auto py-2"
                  :placeholder="tt('activities.notesPlaceholder')" />
      </div>

      <div>
        <span class="sc-label">{{ tt('activities.domains') }}</span>
        <div class="flex flex-wrap gap-2">
          <button v-for="d in domains" :key="d.id" type="button"
                  class="px-3 py-1.5 rounded-full text-[13px] border transition-colors"
                  :class="f.domainIds.includes(d.id) ? 'bg-sc-honey-100 border-sc-honey text-sc-warning-700 font-medium' : 'border-sc-n300 text-sc-n700'"
                  @click="toggleDomain(d.id)">
            {{ d.name_en }}
            <span class="opacity-60">· {{ d.name_bm }}</span>
          </button>
        </div>
      </div>

      <div v-if="(f.scope==='CLASS' || f.scope==='MULTI') && classKids.length">
        <span class="sc-label">{{ tt('activities.whoTookPart') }} ({{ f.participantIds.length }} / {{ classKids.length }})</span>
        <p class="sc-hint mb-2">{{ tt('activities.participantsHint') }}</p>
        <div class="grid gap-2" style="grid-template-columns: repeat(auto-fill,minmax(230px,1fr))">
          <div v-for="k in classKids" :key="k.id" class="border rounded-md p-2"
               :class="f.participantIds.includes(k.id) ? 'border-sc-n300' : 'border-sc-n200 opacity-50'">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" :checked="f.participantIds.includes(k.id)" @change="toggleKid(k.id)" />
              <span class="text-[13px] font-medium text-sc-n900">{{ k.nickname || k.full_name }}</span>
              <span v-if="noTempIds.has(k.id)" class="text-[11px] text-sc-warning-700 ml-auto" :title="tt('noTemp.short')">🌡 {{ tt('noTemp.short') }}</span>
            </label>
            <template v-if="f.participantIds.includes(k.id)">
              <input v-model="f.notes[k.id]" class="sc-input h-8 mt-1.5 text-[12px]" :placeholder="tt('activities.childNote')" />
              <CloseupPicker v-if="photosOn" :consent="k.photo_consent" :files="formPhotos.closeups[k.id] || []" :max="MAX_CLOSEUPS"
                             :preview="preview" @pick="pickCloseups(k.id, $event)" @drop="dropCloseup(k.id, $event)" />
            </template>
          </div>
        </div>
      </div>

      <div v-if="photosOn && f.scope==='INDIVIDUAL' && f.childId" class="border border-sc-n200 rounded-md p-2">
        <CloseupPicker :consent="indivChildren.find(c => String(c.id) === String(f.childId))?.photo_consent"
                       :files="formPhotos.closeups[f.childId] || []" :max="MAX_CLOSEUPS" :preview="preview"
                       @pick="pickCloseups(f.childId, $event)" @drop="dropCloseup(f.childId, $event)" />
      </div>
      <p v-if="!presentKids.length" class="text-[13px] text-sc-warning-700">⚠ {{ tt('activities.nobodyIn') }}</p>

      <div v-if="photosOn" class="space-y-2">
        <span class="sc-label">{{ tt('activities.addPhotos') }} ({{ formPhotos.files.length }}/{{ MAX_PHOTOS }})</span>
        <input type="file" accept="image/*" multiple class="sc-input py-2 h-auto" @change="pickFormPhotos" />
        <p class="sc-hint">{{ tt('activities.photoConsentHint') }}</p>
        <span v-if="formPhotos.prep" class="sc-hint">{{ formPhotos.prep }}</span>
        <span v-if="closeupCount" class="sc-chip-honey">⭐ {{ closeupCount }} {{ tt('activities.closeups') }}</span>
        <p v-if="attachedBytes" class="text-[12px] tnum" :class="overLimit ? 'text-sc-warning-700 font-medium' : 'text-sc-n500'">
          {{ tt('act.attachedSize', { size: mb(attachedBytes), limit: SEND_LIMIT_MB }) }}
        </p>
        <p v-if="groupTooBig" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-2 text-[13px]">
          ⚠ {{ tt('act.groupTooBig', { size: mb(sizeOf(formPhotos.files)), limit: SEND_LIMIT_MB }) }}
        </p>
        <p v-else-if="overLimit" class="sc-card border-sc-warning-700 bg-sc-honey-100 text-sc-warning-700 p-2 text-[13px]">
          ⚠ {{ tt('act.overLimit', { limit: SEND_LIMIT_MB }) }}
        </p>
      </div>

      <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
        <button class="sc-btn-secondary" @click="showForm=false">{{ tt('common.cancel') }}</button>
        <button class="sc-btn-primary" :disabled="busy || groupTooBig || !!next || !f.title || (f.scope==='CLASS' ? !f.classroomId : f.scope==='MULTI' ? (!f.classroomId || !f.participantIds.length) : !f.childId)" @click="save">
          {{ busy ? tt('common.saving') : tt('activities.saveNotify') }}
        </button>
      </div>
    </section>

    <!-- filters + list -->
    <div class="sc-card p-3 flex gap-3 flex-wrap items-end">
      <div class="min-w-[200px]">
        <label class="sc-label" for="fc">{{ tt('common.classroom') }}</label>
        <select id="fc" v-model="filter.classroomId" class="sc-input">
          <option value="">{{ tt('common.allClassrooms') }}</option>
          <ClassOptions :rooms="rooms" />
        </select>
      </div>
      <div class="min-w-[220px]">
        <label class="sc-label" for="fk">{{ tt('common.child') }}</label>
        <select id="fk" v-model="filter.childId" class="sc-input">
          <option value="">{{ tt('activities.anyChild') }}</option>
          <option v-for="c in filterChildren" :key="c.id" :value="c.id">{{ c.full_name }}</option>
        </select>
      </div>
    </div>

    <div class="space-y-3">
      <article v-for="a in acts" :key="a.id" class="sc-card p-4">
        <div class="flex items-start gap-3 flex-wrap">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-semibold text-sc-n900">{{ a.title }}</h3>
              <span :class="a.scope==='INDIVIDUAL' ? 'sc-chip-info' : 'sc-chip-honey'">
                {{ a.scope === 'INDIVIDUAL' ? a.child : a.classroom }}
              </span>
            </div>
            <p v-if="a.description" class="text-[13px] text-sc-n700 mt-1">{{ a.description }}</p>
            <div class="flex flex-wrap gap-1.5 mt-2">
              <span v-for="d in a.domains" :key="d.code" class="sc-chip-neutral">{{ d.name }}</span>
            </div>
          </div>
          <div class="text-right text-[12px] text-sc-n500 shrink-0">
            <div class="tnum">{{ new Date(a.date).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
            <div v-if="a.start_time" class="tnum">{{ a.start_time }}–{{ a.end_time }}</div>
            <div class="mt-1">{{ tt('teacher.nChildren', { n: a.participants.length }) }}</div>
            <!-- The teacher's RPA: staff only, never shown to parents -->
            <NuxtLink :to="`/staff/rpa/${a.id}`" class="inline-flex items-center gap-1.5 mt-2 sc-btn-secondary h-8 px-3 text-[12px]">
              📝 {{ tt('rpa.short') }}
              <span :class="a.rpa === 'REVIEWED' ? 'sc-chip-success' : a.rpa === 'WRITTEN' ? 'sc-chip-warning' : 'sc-chip-neutral'">
                {{ tt('rpa.state.' + (a.rpa || 'NONE')) }}
              </span>
            </NuxtLink>
          </div>
        </div>
        <div class="mt-3 pt-2 border-t border-sc-n200">
          <div v-if="!photosOn" class="sc-hint mb-2">{{ tt('cp.photosOff') }}</div>
          <div v-else-if="a.photos?.length" class="flex gap-2 mb-2 flex-wrap">
            <div v-for="ph in a.photos" :key="ph.id" class="relative">
              <img :src="`/api/files/${ph.file_id}?thumb=1`" :alt="a.title"
                   class="w-20 h-20 object-cover rounded-md border border-sc-n200" loading="lazy" />
              <button class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-sc-danger-700 text-white
                             text-[11px] grid place-items-center" :title="tt('act.removePhoto')"
                      @click="removePhoto(ph.id)">×</button>
            </div>
          </div>
          <button v-if="photosOn && upload.activityId !== a.id && (a.photos?.length || 0) < MAX_PHOTOS" class="sc-btn-ghost h-8"
                  @click="upload.activityId = a.id; upload.result = null; upload.files = []">
            + {{ tt('activities.addPhotos') }} ({{ a.photos?.length || 0 }}/{{ MAX_PHOTOS }})
          </button>
          <span v-else-if="photosOn && upload.activityId !== a.id" class="sc-hint">
            {{ MAX_PHOTOS }} {{ tt('activities.photoLimit') }}
          </span>
          <div v-else class="space-y-2">
            <input type="file" accept="image/*" multiple class="sc-input py-2 h-auto" @change="pickFiles" />
            <p class="sc-hint">
              {{ tt('act.uploadHint', { n: MAX_PHOTOS }) }}
            </p>
            <div v-if="upload.result" class="text-[13px] text-sc-success-700">
              ✓ {{ tt('act.uploadedTagged', { n: upload.result.uploaded, k: upload.result.tagged }) }}
              <span v-if="upload.result.withheld?.length" class="text-sc-warning-700 block">
                {{ tt('activities.notTagged') }}: {{ upload.result.withheld.join(', ') }}
              </span>
            </div>
            <div class="flex gap-2">
              <button class="sc-btn-secondary h-8" @click="upload.activityId = null">{{ tt('common.close') }}</button>
              <span v-if="upload.prep" class="sc-hint self-center">{{ upload.prep }}</span>
              <button class="sc-btn-primary h-8" :disabled="upload.busy || !upload.files.length" @click="sendPhotos">
                {{ upload.busy ? tt('activities.uploading') : `${tt('activities.upload')} ${upload.files.length}` }}
              </button>
            </div>
          </div>
        </div>

        <details v-if="photosOn" class="mt-2" :open="a.closeups?.length > 0">
          <summary class="text-[13px] text-sc-orange-700 cursor-pointer">⭐ {{ tt('activities.closeups') }} ({{ a.closeups?.length || 0 }})</summary>
          <p class="sc-hint mt-1">{{ tt('activities.closeupHint', { max: MAX_CLOSEUPS }) }}</p>
          <ul class="mt-1 space-y-2">
            <li v-for="p in a.participants" :key="p.id" class="flex items-center gap-2 flex-wrap">
              <span class="text-[13px] font-medium w-32 truncate">{{ p.nickname || p.name }}</span>
              <div v-for="ph in a.closeups.filter(c => c.child_id === p.id)" :key="ph.id" class="relative">
                <img :src="`/api/files/${ph.file_id}?thumb=1`" :alt="p.name" class="w-12 h-12 object-cover rounded-md border border-sc-n200" loading="lazy" />
                <button class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-sc-danger-700 text-white text-[11px] grid place-items-center"
                        :title="tt('act.removePhoto')" @click="removePhoto(ph.id)">×</button>
              </div>
              <span v-if="!p.photo_consent" class="sc-hint">{{ tt('activities.noConsent') }}</span>
              <span v-else-if="later.activityId === a.id && later.childId === p.id" class="sc-hint">{{ later.prep || tt('activities.uploading') }}</span>
              <label v-else-if="a.closeups.filter(c => c.child_id === p.id).length < MAX_CLOSEUPS"
                     class="sc-btn-ghost h-8 cursor-pointer" :class="later.busy ? 'pointer-events-none opacity-50' : ''">
                + {{ tt('activities.closeup') }}
                <input type="file" accept="image/*" multiple class="hidden" @change="sendLaterCloseups(a.id, p.id, $event)" />
              </label>
            </li>
          </ul>
        </details>

        <details v-if="a.participants.some(p=>p.note)" class="mt-2">
          <summary class="text-[13px] text-sc-orange-700 cursor-pointer">{{ tt('activities.individualNotes') }}</summary>
          <ul class="mt-1 text-[13px] text-sc-n700 space-y-0.5">
            <li v-for="p in a.participants.filter(p=>p.note)" :key="p.id">
              <strong>{{ p.nickname || p.name }}:</strong> {{ p.note }}
            </li>
          </ul>
        </details>
      </article>
      <div v-if="!acts?.length" class="sc-card p-10 text-center">
        <p class="text-sc-n500 mb-3">{{ tt('activities.none') }}</p>
        <button class="sc-btn-primary" @click="showForm=true">{{ tt('activities.recordFirst') }}</button>
      </div>
    </div>
  </div>
</template>

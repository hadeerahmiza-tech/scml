<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.progress' })
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const { data: children } = await useFetch('/api/admin/children')
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: domains } = await useFetch('/api/staff/domains')
const roomFilter = ref('')
const filteredChildren = computed(() => {
  if (!children.value) return []
  if (!roomFilter.value) return children.value
  return children.value.filter(c => String(c.classroom_id) === String(roomFilter.value))
})
const childId = ref('')
const { data: obs, refresh } = await useFetch('/api/staff/observations', {
  query: computed(() => ({ childId: childId.value || undefined })),
  immediate: false,
})
watch(childId, () => childId.value && refresh())

const MAX_PHOTOS = 3
const { prepareAll } = useImagePrep()
const formPhotos = reactive({ files: [], prep: '' })

async function pickPhotos(e) {
  const chosen = Array.from(e.target.files || []).slice(0, MAX_PHOTOS)
  if (!chosen.length) { formPhotos.files = []; return }
  formPhotos.prep = t('progress.preparing')
  formPhotos.files = await prepareAll(chosen, (n, total) => { formPhotos.prep = `${n}/${total}` })
  formPhotos.prep = ''
}

const f = reactive({ domainId: '', level: 'DEVELOPING', note: '', observedOn: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }) })
// An observation is of something seen here, so the child must have checked in that day.
const { data: presentIds } = await useFetch('/api/staff/present', { query: computed(() => ({ date: f.observedOn })) })
const wasIn = computed(() => (presentIds.value || []).includes(Number(childId.value)))
const busy = ref(false); const ok = ref(''); const err = ref('')
const levels = computed(() => [['EMERGING', t('progress.emerging')], ['DEVELOPING', t('progress.developing')], ['ACHIEVED', t('progress.achieved')]])
const levelChip = { ACHIEVED:'sc-chip-success', DEVELOPING:'sc-chip-warning', EMERGING:'sc-chip-neutral' }

async function save() {
  ok.value=''; err.value=''; busy.value = true
  try {
    const r = await $fetch('/api/staff/observations', { method: 'POST', body: { childId: childId.value, ...f } })
    if (formPhotos.files.length && r.id) {
      const fd = new FormData()
      fd.append('observationId', String(r.id))
      formPhotos.files.forEach(file => fd.append('photos', file))
      await $fetch('/api/staff/observation-photos', { method: 'POST', body: fd })
    }
    ok.value = t('progress.saved')
    f.note = ''
    formPhotos.files = []
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = false }
}
async function removeObs(id) {
  if (!confirm(t('sprog.deleteConfirm'))) return
  await $fetch('/api/admin/progress/delete', { method: 'POST', body: { id } })
  await refresh()
}

// Through /api/files, which checks who is asking: storage URLs are private and never served.
const photoUrl = (fileId, thumb = true) => `/api/files/${fileId}${thumb ? '?thumb=1' : ''}`
const openPhoto = (fileId) => window.open(photoUrl(fileId, false), '_blank')
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <h1 class="text-xl font-semibold">{{ t('progress.title') }}</h1>
    <p class="sc-hint">{{ t('progress.sub') }}</p>

    <div class="sc-card p-3 flex gap-3 flex-wrap items-end">
      <div class="min-w-[200px]">
        <label class="sc-label" for="rf">{{ t('common.classroom') }}</label>
        <select id="rf" v-model="roomFilter" class="sc-input" @change="childId = ''">
          <option value="">{{ t('progress.allClassrooms') }}</option>
          <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
      </div>
      <div class="min-w-[250px] flex-1">
        <label class="sc-label" for="c">{{ t('common.child') }}</label>
        <select id="c" v-model="childId" class="sc-input">
          <option value="">{{ t('progress.chooseChild') }}</option>
          <option v-for="c in filteredChildren" :key="c.id" :value="c.id">{{ c.full_name }} — {{ c.classroom?.name }}</option>
        </select>
      </div>
    </div>

    <template v-if="childId">
      <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
      <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

      <section class="sc-card p-4 space-y-3">
        <h2 class="font-semibold">{{ t('progress.addObservation') }}</h2>
        <div class="grid sm:grid-cols-3 gap-3">
          <div>
            <label class="sc-label" for="d">{{ t('progress.domain') }}</label>
            <select id="d" v-model="f.domainId" class="sc-input">
              <option value="">{{ t('common.chooseOne') }}</option>
              <option v-for="d in domains" :key="d.id" :value="d.id">{{ d.name_en }}</option>
            </select>
          </div>
          <div>
            <label class="sc-label" for="l">{{ t('progress.level') }}</label>
            <select id="l" v-model="f.level" class="sc-input">
              <option v-for="l in levels" :key="l[0]" :value="l[0]">{{ l[1] }}</option>
            </select>
          </div>
          <div><label class="sc-label" for="o">{{ t('progress.observedOn') }}</label><input id="o" v-model="f.observedOn" type="date" class="sc-input" /></div>
        </div>
        <div>
          <label class="sc-label" for="n">{{ t('progress.whatSaw') }}</label>
          <input id="n" v-model="f.note" class="sc-input" :placeholder="t('progress.notePlaceholder')" />
        </div>
        <div class="space-y-2">
          <label class="sc-label">{{ t('progress.addPhotos') }} ({{ formPhotos.files.length }}/{{ MAX_PHOTOS }})</label>
          <input type="file" accept="image/*" multiple class="sc-input py-2 h-auto" @change="pickPhotos" />
          <span v-if="formPhotos.prep" class="sc-hint">{{ formPhotos.prep }}</span>
        </div>
        <NoTempBanner v-if="wasIn" :date="f.observedOn" :child-id="childId" />
        <p v-if="!wasIn" class="text-[13px] text-sc-warning-700">⚠ {{ t('progress.notCheckedIn') }}</p>
        <button class="sc-btn-primary" :disabled="busy || !f.domainId || !wasIn" @click="save">{{ t('progress.save') }}</button>
      </section>

      <div class="space-y-3">
        <article v-for="o in obs" :key="o.id" class="sc-card p-4">
          <div class="flex items-center gap-2 flex-wrap mb-1">
            <span class="tnum text-sc-n500 text-[13px]">{{ new Date(o.observed_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
            <span class="font-medium text-sc-n900">{{ o.domain.name_en }}</span>
            <span :class="levelChip[o.level]">{{ o.level.toLowerCase() }}</span>
            <button v-if="isAdmin" class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700 ml-auto" :title="t('greetings.delete')" @click="removeObs(o.id)">✕</button>
          </div>
          <p v-if="o.note" class="text-sc-n700 text-[14px]">{{ o.note }}</p>
          <div v-if="o.photos?.length" class="flex gap-2 mt-2 flex-wrap">
            <img v-for="p in o.photos" :key="p.id" :src="photoUrl(p.file_id)" alt=""
                 class="w-20 h-20 rounded-md object-cover border border-sc-n200 cursor-pointer"
                 @click="openPhoto(p.file_id)" />
          </div>
        </article>
        <div v-if="!obs?.length" class="sc-card p-10 text-center text-sc-n500">{{ t('progress.none') }}</div>
      </div>
    </template>
  </div>
</template>

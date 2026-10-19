<script setup>
const { t } = useLang()
definePageMeta({ title: 'Progress' })
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const { data: children } = await useFetch('/api/admin/children')
const { data: domains } = await useFetch('/api/staff/domains')
const childId = ref('')
const { data: obs, refresh } = await useFetch('/api/staff/observations', {
  query: computed(() => ({ childId: childId.value || undefined })),
  immediate: false,
})
watch(childId, () => childId.value && refresh())

const f = reactive({ domainId: '', level: 'DEVELOPING', note: '', observedOn: new Date().toISOString().slice(0,10) })
const busy = ref(false); const ok = ref(''); const err = ref('')
const levels = computed(() => [['EMERGING', t('progress.emerging')], ['DEVELOPING', t('progress.developing')], ['ACHIEVED', t('progress.achieved')]])
const levelChip = { ACHIEVED:'sc-chip-success', DEVELOPING:'sc-chip-warning', EMERGING:'sc-chip-neutral' }

async function save() {
  ok.value=''; err.value=''; busy.value = true
  try {
    await $fetch('/api/staff/observations', { method: 'POST', body: { childId: childId.value, ...f } })
    ok.value = t('progress.saved')
    f.note = ''
    await refresh()
  } catch (e) { err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value = false }
}
async function removeObs(id) {
  if (!confirm('Delete this observation?')) return
  await $fetch('/api/admin/progress/delete', { method: 'POST', body: { id } })
  await refresh()
}
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <h1 class="text-xl font-semibold">{{ t('progress.title') }}</h1>
    <p class="sc-hint">{{ t('progress.sub') }}</p>

    <div class="sc-card p-3">
      <label class="sc-label" for="c">{{ t('common.child') }}</label>
      <select id="c" v-model="childId" class="sc-input max-w-md">
        <option value="">{{ t('progress.chooseChild') }}</option>
        <option v-for="c in children" :key="c.id" :value="c.id">{{ c.full_name }} — {{ c.classroom?.name }}</option>
      </select>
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
        <button class="sc-btn-primary" :disabled="busy || !f.domainId" @click="save">{{ t('progress.save') }}</button>
      </section>

      <div class="sc-card overflow-x-auto">
        <table class="sc-table">
          <thead><tr><th>{{ t('common.date') }}</th><th>{{ t('progress.domain') }}</th><th>{{ t('progress.level') }}</th><th>{{ t('common.notes') }}</th><th v-if="isAdmin"></th></tr></thead>
          <tbody>
            <tr v-for="o in obs" :key="o.id">
              <td class="tnum text-sc-n500">{{ new Date(o.observed_on).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
              <td class="font-medium text-sc-n900">{{ o.domain.name_en }}</td>
              <td><span :class="levelChip[o.level]">{{ o.level.toLowerCase() }}</span></td>
              <td class="text-sc-n700">{{ o.note || '—' }}</td>
              <td v-if="isAdmin" class="text-right"><button class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" title="Delete" @click="removeObs(o.id)">✕</button></td>
            </tr>
            <tr v-if="!obs?.length"><td :colspan="isAdmin ? 5 : 4" class="text-center py-8 text-sc-n500">{{ t('progress.none') }}</td></tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

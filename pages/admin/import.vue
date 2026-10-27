<script setup>
const { t, dateLocale, locale } = useLang()
definePageMeta({ title: 'nav.import' })
const entities = computed(() => [
  { key: 'classrooms', label: t('import.entityClassrooms'), order: 1, note: t('import.entityClassroomsNote') },
  { key: 'staff', label: t('import.entityStaff'), order: 2, note: t('import.entityStaffNote') },
  { key: 'children', label: t('import.entityChildren'), order: 3, note: t('import.entityChildrenNote') },
])
const entity = ref('children')
const file = ref(null)
const step = ref(1)
const busy = ref(false)
const err = ref('')
const result = ref(null)
const mode = ref('SKIP_ERRORS')
const onlyErrors = ref(false)
const committed = ref(null)

const { data: batches, refresh: refreshBatches } = await useFetch('/api/admin/import')
const { centres, multi: multiBranch, soleCentreId } = await useCentres()
const centreId = ref('')

const shown = computed(() => {
  const rows = result.value?.rows || []
  return onlyErrors.value ? rows.filter(r => r.verdict === 'ERROR') : rows
})

function pick(e) { file.value = e.target.files?.[0] || null; err.value = '' }

async function upload() {
  if (!file.value) { err.value = t('import.chooseFileFirst'); return }
  busy.value = true; err.value = ''
  try {
    const fd = new FormData()
    fd.append('entity', entity.value)
    fd.append('file', file.value)
    // Falls back to the one branch a single-branch admin covers; the server does the same.
    if (centreId.value || soleCentreId.value) fd.append('centre_id', String(centreId.value || soleCentreId.value))
    result.value = await $fetch('/api/admin/import/upload', { method: 'POST', body: fd })
    step.value = 2
  } catch (e) { err.value = e?.data?.message || t('import.couldNotRead') }
  finally { busy.value = false }
}

async function commit() {
  busy.value = true; err.value = ''
  try {
    committed.value = await $fetch(`/api/admin/import/${result.value.batchId}/commit`, {
      method: 'POST', body: { mode: mode.value },
    })
    step.value = 3
    refreshBatches()
  } catch (e) { err.value = e?.data?.message || t('import.couldNotImport') }
  finally { busy.value = false }
}

async function undo(id) {
  if (!confirm(t('import.undoConfirm'))) return
  try {
    const r = await $fetch(`/api/admin/import/${id}/undo`, { method: 'POST' })
    alert(t('import.undoneSummary', { removed: r.removed, restored: r.restored }))
    refreshBatches()
  } catch (e) { alert(e?.data?.message || t('import.couldNotUndo')) }
}

function reset() { step.value = 1; result.value = null; committed.value = null; file.value = null; err.value = '' }

const verdictClass = { CREATE: 'sc-chip-success', UPDATE: 'sc-chip-warning', UNCHANGED: 'sc-chip-neutral', ERROR: 'sc-chip-danger' }
</script>

<template>
  <div class="space-y-5 max-w-6xl">
    <h1 class="text-xl font-semibold">{{ t('import.title') }}</h1>

    <!-- stepper -->
    <ol class="flex items-center gap-2 text-[13px]">
      <li v-for="(s,i) in [t('import.stepChoose'),t('import.stepPreview'),t('import.stepDone')]" :key="s"
          class="flex items-center gap-2">
        <span class="w-6 h-6 rounded-full grid place-items-center text-[12px] font-semibold"
              :class="step > i+1 ? 'bg-sc-success-700 text-white' : step===i+1 ? 'bg-sc-orange-700 text-white' : 'bg-sc-n100 text-sc-n500'">
          {{ step > i+1 ? '✓' : i+1 }}
        </span>
        <span :class="step===i+1 ? 'font-medium text-sc-n900' : 'text-sc-n500'">{{ s }}</span>
        <span v-if="i<2" class="w-8 h-px bg-sc-n200" />
      </li>
    </ol>

    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <!-- STEP 1 -->
    <div v-if="step===1" class="grid lg:grid-cols-3 gap-5">
      <section class="sc-card p-5 lg:col-span-2 space-y-4">
        <div>
          <label class="sc-label">{{ t('import.whatContain') }}</label>
          <div class="space-y-2">
            <label v-for="e in entities" :key="e.key"
                   class="flex items-start gap-3 p-3 rounded-md border cursor-pointer"
                   :class="entity===e.key ? 'border-sc-orange bg-sc-orange-50' : 'border-sc-n200'">
              <input type="radio" :value="e.key" v-model="entity" class="mt-1" />
              <div>
                <div class="font-medium text-sc-n900">{{ e.order }}. {{ e.label }}</div>
                <div class="sc-hint">{{ e.note }}</div>
              </div>
            </label>
          </div>
        </div>

        <BranchPicker v-if="multiBranch" v-model="centreId" :centres="centres" id="im-branch" />

        <div>
          <label class="sc-label" for="f">{{ t('import.spreadsheetLabel') }}</label>
          <input id="f" type="file" accept=".xlsx" class="sc-input py-2 h-auto" @change="pick" />
          <p class="sc-hint mt-1">{{ t('import.neverDeletes') }}</p>
        </div>

        <button class="sc-btn-primary" :disabled="busy || !file" @click="upload">
          {{ busy ? t('import.reading') : t('import.uploadAndCheck') }}
        </button>
      </section>

      <aside class="sc-card p-5 space-y-3">
        <h2 class="font-semibold">{{ t('import.startTemplate') }}</h2>
        <p class="sc-hint">{{ t('import.templateHint') }}</p>
        <a :href="`/api/admin/import/template?entity=${entity}`" class="sc-btn-secondary w-full">
          ↧ {{ t('import.downloadTemplate', { label: entities.find(e=>e.key===entity).label }) }}
        </a>
        <div class="text-[12px] text-sc-n500 pt-2 border-t border-sc-n200 space-y-1">
          <p><strong>{{ t('import.keepIdBold') }}</strong> {{ t('import.keepIdRest') }}</p>
          <p>{{ t('import.blankKeepPre') }} <code>--CLEAR--</code> {{ t('import.blankKeepPost') }}</p>
        </div>
      </aside>
    </div>

    <!-- STEP 2 -->
    <div v-if="step===2 && result" class="space-y-4">
      <div class="sc-card p-4 flex flex-wrap items-center gap-4">
        <div class="flex gap-4 tnum">
          <div><span class="text-2xl font-semibold">{{ result.total }}</span> <span class="sc-hint">{{ t('import.rows') }}</span></div>
          <div><span class="text-2xl font-semibold text-sc-success-700">{{ result.counts.CREATE }}</span> <span class="sc-hint">{{ t('import.create') }}</span></div>
          <div><span class="text-2xl font-semibold text-sc-warning-700">{{ result.counts.UPDATE }}</span> <span class="sc-hint">{{ t('import.update') }}</span></div>
          <div><span class="text-2xl font-semibold text-sc-n500">{{ result.counts.UNCHANGED }}</span> <span class="sc-hint">{{ t('import.unchanged') }}</span></div>
          <div><span class="text-2xl font-semibold text-sc-danger-700">{{ result.counts.ERROR }}</span> <span class="sc-hint">{{ t('import.errors') }}</span></div>
        </div>
        <label class="ml-auto flex items-center gap-2 text-[13px]">
          <input type="checkbox" v-model="onlyErrors" /> {{ t('import.showErrorsOnly') }}
        </label>
      </div>

      <div v-if="result.unmatchedColumns?.length" class="sc-card border-sc-warning-700 bg-sc-honey-100 p-3 text-[13px] text-sc-warning-700">
        {{ t('import.unmatchedColumns', { cols: result.unmatchedColumns.join(', ') }) }}
      </div>

      <div class="sc-card overflow-x-auto max-h-[420px]">
        <table class="sc-table">
          <thead><tr><th class="w-16">{{ t('import.colRow') }}</th><th class="w-28">{{ t('import.colVerdict') }}</th><th>{{ t('import.colRecord') }}</th><th>{{ t('import.colDetail') }}</th></tr></thead>
          <tbody>
            <tr v-for="r in shown" :key="r.row_number">
              <td class="tnum text-sc-n500">{{ r.row_number }}</td>
              <td><span :class="verdictClass[r.verdict]">{{ r.verdict.toLowerCase() }}</span></td>
              <td class="font-medium text-sc-n900">{{ r.label || '—' }}</td>
              <td>
                <ul v-if="r.errors.length" class="text-[13px] text-sc-danger-700 space-y-0.5">
                  <li v-for="(e,i) in r.errors" :key="i"><strong>{{ e.column }}</strong> — {{ serverText(e.message, locale) }}</li>
                </ul>
                <div v-else-if="r.changes && Object.keys(r.changes).length" class="text-[13px] text-sc-n500">
                  <span v-for="(v,k) in r.changes" :key="k" class="mr-3">
                    {{ k }}: <span class="line-through">{{ v[0] ?? '—' }}</span> → <span class="text-sc-n900">{{ v[1] }}</span>
                  </span>
                </div>
                <span v-else class="text-sc-n500">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="sc-card p-4 flex flex-wrap items-center gap-4">
        <div class="space-y-1.5">
          <label class="flex items-center gap-2 text-[13px]">
            <input type="radio" value="SKIP_ERRORS" v-model="mode" />
            {{ t('import.importValidSkip', { count: result.counts.ERROR }) }}
          </label>
          <label class="flex items-center gap-2 text-[13px]">
            <input type="radio" value="ALL_OR_NOTHING" v-model="mode" />
            {{ t('import.allOrNothing') }}
          </label>
        </div>
        <div class="ml-auto flex gap-2">
          <button class="sc-btn-secondary" @click="reset">{{ t('import.startOver') }}</button>
          <a v-if="result.counts.ERROR" :href="`/api/admin/import/${result.batchId}/errors`" class="sc-btn-secondary">↧ {{ t('import.errorReport') }}</a>
          <button class="sc-btn-primary" :disabled="busy" @click="commit">
            {{ busy ? t('import.importing') : t('import.importAction') }}
          </button>
        </div>
      </div>
    </div>

    <!-- STEP 3 -->
    <div v-if="step===3 && committed" class="sc-card p-6 space-y-4">
      <div class="flex items-center gap-3">
        <span class="w-10 h-10 rounded-full bg-[#E8F5EF] text-sc-success-700 grid place-items-center text-xl">✓</span>
        <div>
          <h2 class="font-semibold text-lg">{{ t('import.importFinished') }}</h2>
          <p class="sc-hint">{{ t('import.summary', { created: committed.created, updated: committed.updated, unchanged: result.counts.UNCHANGED, skipped: result.counts.ERROR }) }}</p>
        </div>
      </div>
      <div class="flex gap-2 flex-wrap">
        <NuxtLink :to="entity==='children' ? '/admin/children' : entity==='staff' ? '/admin/users' : '/admin/classes'" class="sc-btn-primary">{{ t('import.viewImported') }}</NuxtLink>
        <a v-if="result.counts.ERROR" :href="`/api/admin/import/${result.batchId}/errors`" class="sc-btn-secondary">↧ {{ t('import.downloadErrorReport') }}</a>
        <button class="sc-btn-secondary" @click="reset">{{ t('import.importAnother') }}</button>
      </div>
      <p class="sc-hint">{{ t('import.fixErrorsHint') }}</p>
    </div>

    <!-- history -->
    <section class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">{{ t('import.historyTitle') }}</h2></header>
      <table class="sc-table">
        <thead><tr><th>{{ t('import.colFile') }}</th><th>{{ t('import.colType') }}</th><th>{{ t('import.colStatus') }}</th><th class="text-right">{{ t('import.colCreated') }}</th><th class="text-right">{{ t('import.colUpdated') }}</th><th class="text-right">{{ t('import.colErrors') }}</th><th>{{ t('import.colWhen') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="b in batches" :key="b.id">
            <td class="font-medium text-sc-n900">{{ b.file_name }}</td>
            <td><span class="sc-chip-neutral">{{ t({ CLASSROOM: 'import.entityClassrooms', STAFF: 'import.entityStaff', CHILD: 'import.entityChildren' }[b.entity] || b.entity) }}</span></td>
            <td>
              <span :class="b.status==='COMPLETED' ? 'sc-chip-success' : b.status==='UNDONE' ? 'sc-chip-neutral' : b.status==='FAILED' ? 'sc-chip-danger' : 'sc-chip-warning'">
                {{ b.status.toLowerCase() }}
              </span>
            </td>
            <td class="text-right tnum">{{ b.created_count }}</td>
            <td class="text-right tnum">{{ b.updated_count }}</td>
            <td class="text-right tnum">{{ b.error_count }}</td>
            <td class="text-[12px] text-sc-n500">{{ new Date(b.created_at).toLocaleString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
            <td class="text-right">
              <button v-if="b.can_undo" class="sc-btn-ghost h-8" @click="undo(b.id)">{{ t('import.undo') }}</button>
              <span v-else-if="b.status==='COMPLETED'" class="text-[12px] text-sc-n500">{{ t('import.undoWindowPassed') }}</span>
            </td>
          </tr>
          <tr v-if="!batches?.length"><td colspan="8" class="text-center py-8 text-sc-n500">{{ t('import.noImports') }}</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

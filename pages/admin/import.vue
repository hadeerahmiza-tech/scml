<script setup>
definePageMeta({ title: 'Import' })
const entities = [
  { key: 'classrooms', label: 'Classrooms', order: 1, note: 'Import these first — staff and children both refer to classroom names.' },
  { key: 'staff', label: 'Staff (teachers & admins)', order: 2, note: 'Needs classrooms if you want to assign them.' },
  { key: 'children', label: 'Children & guardians', order: 3, note: 'Needs classrooms. Guardians with an email get a parent login.' },
]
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

const shown = computed(() => {
  const rows = result.value?.rows || []
  return onlyErrors.value ? rows.filter(r => r.verdict === 'ERROR') : rows
})

function pick(e) { file.value = e.target.files?.[0] || null; err.value = '' }

async function upload() {
  if (!file.value) { err.value = 'Choose a spreadsheet first.'; return }
  busy.value = true; err.value = ''
  try {
    const fd = new FormData()
    fd.append('entity', entity.value)
    fd.append('file', file.value)
    result.value = await $fetch('/api/admin/import/upload', { method: 'POST', body: fd })
    step.value = 2
  } catch (e) { err.value = e?.data?.message || 'Could not read that file.' }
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
  } catch (e) { err.value = e?.data?.message || 'Could not import.' }
  finally { busy.value = false }
}

async function undo(id) {
  if (!confirm('Undo this import? Records it created will be removed and records it changed will be put back.')) return
  try {
    const r = await $fetch(`/api/admin/import/${id}/undo`, { method: 'POST' })
    alert(`Undone. ${r.removed} record(s) removed, ${r.restored} restored.`)
    refreshBatches()
  } catch (e) { alert(e?.data?.message || 'Could not undo.') }
}

function reset() { step.value = 1; result.value = null; committed.value = null; file.value = null; err.value = '' }

const verdictClass = { CREATE: 'sc-chip-success', UPDATE: 'sc-chip-warning', UNCHANGED: 'sc-chip-neutral', ERROR: 'sc-chip-danger' }
</script>

<template>
  <div class="space-y-5 max-w-6xl">
    <h1 class="text-xl font-semibold">Import from Excel</h1>

    <!-- stepper -->
    <ol class="flex items-center gap-2 text-[13px]">
      <li v-for="(s,i) in ['Choose & upload','Check the preview','Done']" :key="s"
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
          <label class="sc-label">What does this file contain?</label>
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

        <div>
          <label class="sc-label" for="f">Spreadsheet (.xlsx, max 5 MB, 2,000 rows)</label>
          <input id="f" type="file" accept=".xlsx" class="sc-input py-2 h-auto" @change="pick" />
          <p class="sc-hint mt-1">Importing never deletes anything. Rows that already exist are updated, not duplicated.</p>
        </div>

        <button class="sc-btn-primary" :disabled="busy || !file" @click="upload">
          {{ busy ? 'Reading…' : 'Upload and check' }}
        </button>
      </section>

      <aside class="sc-card p-5 space-y-3">
        <h2 class="font-semibold">Start with the template</h2>
        <p class="sc-hint">It carries your real classroom names, dropdown lists and the right column formats.</p>
        <a :href="`/api/admin/import/template?entity=${entity}`" class="sc-btn-secondary w-full">
          ↧ Download {{ entities.find(e=>e.key===entity).label }} template
        </a>
        <div class="text-[12px] text-sc-n500 pt-2 border-t border-sc-n200 space-y-1">
          <p><strong>Keep ID columns as Text.</strong> If Excel turns a MyKid into a number it loses the leading zero and the row fails.</p>
          <p>Leave a cell blank to keep the current value. Type <code>--CLEAR--</code> to empty it.</p>
        </div>
      </aside>
    </div>

    <!-- STEP 2 -->
    <div v-if="step===2 && result" class="space-y-4">
      <div class="sc-card p-4 flex flex-wrap items-center gap-4">
        <div class="flex gap-4 tnum">
          <div><span class="text-2xl font-semibold">{{ result.total }}</span> <span class="sc-hint">rows</span></div>
          <div><span class="text-2xl font-semibold text-sc-success-700">{{ result.counts.CREATE }}</span> <span class="sc-hint">create</span></div>
          <div><span class="text-2xl font-semibold text-sc-warning-700">{{ result.counts.UPDATE }}</span> <span class="sc-hint">update</span></div>
          <div><span class="text-2xl font-semibold text-sc-n500">{{ result.counts.UNCHANGED }}</span> <span class="sc-hint">unchanged</span></div>
          <div><span class="text-2xl font-semibold text-sc-danger-700">{{ result.counts.ERROR }}</span> <span class="sc-hint">errors</span></div>
        </div>
        <label class="ml-auto flex items-center gap-2 text-[13px]">
          <input type="checkbox" v-model="onlyErrors" /> Show errors only
        </label>
      </div>

      <div v-if="result.unmatchedColumns?.length" class="sc-card border-sc-warning-700 bg-sc-honey-100 p-3 text-[13px] text-sc-warning-700">
        These columns were not recognised and will be ignored: {{ result.unmatchedColumns.join(', ') }}
      </div>

      <div class="sc-card overflow-x-auto max-h-[420px]">
        <table class="sc-table">
          <thead><tr><th class="w-16">Row</th><th class="w-28">Verdict</th><th>Record</th><th>Detail</th></tr></thead>
          <tbody>
            <tr v-for="r in shown" :key="r.row_number">
              <td class="tnum text-sc-n500">{{ r.row_number }}</td>
              <td><span :class="verdictClass[r.verdict]">{{ r.verdict.toLowerCase() }}</span></td>
              <td class="font-medium text-sc-n900">{{ r.label || '—' }}</td>
              <td>
                <ul v-if="r.errors.length" class="text-[13px] text-sc-danger-700 space-y-0.5">
                  <li v-for="(e,i) in r.errors" :key="i"><strong>{{ e.column }}</strong> — {{ e.message }}</li>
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
            Import the valid rows, skip the {{ result.counts.ERROR }} with errors
          </label>
          <label class="flex items-center gap-2 text-[13px]">
            <input type="radio" value="ALL_OR_NOTHING" v-model="mode" />
            All or nothing — do not import unless every row is clean
          </label>
        </div>
        <div class="ml-auto flex gap-2">
          <button class="sc-btn-secondary" @click="reset">Start over</button>
          <a v-if="result.counts.ERROR" :href="`/api/admin/import/${result.batchId}/errors`" class="sc-btn-secondary">↧ Error report</a>
          <button class="sc-btn-primary" :disabled="busy" @click="commit">
            {{ busy ? 'Importing…' : 'Import' }}
          </button>
        </div>
      </div>
    </div>

    <!-- STEP 3 -->
    <div v-if="step===3 && committed" class="sc-card p-6 space-y-4">
      <div class="flex items-center gap-3">
        <span class="w-10 h-10 rounded-full bg-[#E8F5EF] text-sc-success-700 grid place-items-center text-xl">✓</span>
        <div>
          <h2 class="font-semibold text-lg">Import finished</h2>
          <p class="sc-hint">{{ committed.created }} created · {{ committed.updated }} updated · {{ result.counts.UNCHANGED }} unchanged · {{ result.counts.ERROR }} skipped</p>
        </div>
      </div>
      <div class="flex gap-2 flex-wrap">
        <NuxtLink :to="entity==='children' ? '/admin/children' : entity==='staff' ? '/admin/users' : '/admin/classes'" class="sc-btn-primary">View imported records</NuxtLink>
        <a v-if="result.counts.ERROR" :href="`/api/admin/import/${result.batchId}/errors`" class="sc-btn-secondary">↧ Download error report</a>
        <button class="sc-btn-secondary" @click="reset">Import another file</button>
      </div>
      <p class="sc-hint">Fix the errors in the downloaded file and upload the whole file again — rows already imported are recognised and left alone.</p>
    </div>

    <!-- history -->
    <section class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">Import history</h2></header>
      <table class="sc-table">
        <thead><tr><th>File</th><th>Type</th><th>Status</th><th class="text-right">Created</th><th class="text-right">Updated</th><th class="text-right">Errors</th><th>When</th><th></th></tr></thead>
        <tbody>
          <tr v-for="b in batches" :key="b.id">
            <td class="font-medium text-sc-n900">{{ b.file_name }}</td>
            <td><span class="sc-chip-neutral">{{ b.entity }}</span></td>
            <td>
              <span :class="b.status==='COMPLETED' ? 'sc-chip-success' : b.status==='UNDONE' ? 'sc-chip-neutral' : b.status==='FAILED' ? 'sc-chip-danger' : 'sc-chip-warning'">
                {{ b.status.toLowerCase() }}
              </span>
            </td>
            <td class="text-right tnum">{{ b.created_count }}</td>
            <td class="text-right tnum">{{ b.updated_count }}</td>
            <td class="text-right tnum">{{ b.error_count }}</td>
            <td class="text-[12px] text-sc-n500">{{ new Date(b.created_at).toLocaleString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
            <td class="text-right">
              <button v-if="b.can_undo" class="sc-btn-ghost h-8" @click="undo(b.id)">Undo</button>
              <span v-else-if="b.status==='COMPLETED'" class="text-[12px] text-sc-n500">Undo window passed</span>
            </td>
          </tr>
          <tr v-if="!batches?.length"><td colspan="8" class="text-center py-8 text-sc-n500">No imports yet.</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

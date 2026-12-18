<script setup>
const { t, dateLocale, locale } = useLang()
definePageMeta({ title: 'nav.invoices' })
const status = ref('')
const { data, refresh } = await useFetch('/api/admin/invoices', { query: { status } })
const money = (n) => 'RM ' + Number(n||0).toLocaleString(dateLocale.value,{minimumFractionDigits:2,maximumFractionDigits:2})
const now = new Date()
const g = reactive({ year: now.getFullYear(), month: now.getMonth()+1 })
const preview = ref(null); const busy = ref(false); const genErr = ref(''); const genOk = ref('')
// The preview's result words come from the server; shown in the viewer's language.
const previewWord = { 'will create': 'inv.willCreate', 'already invoiced': 'inv.alreadyInvoiced', 'no fee plan': 'inv.noFeePlan', created: 'inv.created', failed: 'inv.failed' }
const resultChip = { 'will create': 'sc-chip-success', created: 'sc-chip-success', failed: 'sc-chip-danger' }
// After creating, the list stays up showing what happened to each child.
const done = ref(false)
const chip = { PAID:'sc-chip-success', UNPAID:'sc-chip-warning', OVERDUE:'sc-chip-danger', PARTIAL:'sc-chip-warning', CANCELLED:'sc-chip-neutral', DRAFT:'sc-chip-neutral' }
// Why nothing can be created, so an empty "Create 0" never leaves the admin guessing.
const willCreate = computed(() => (preview.value || []).filter((p) => p.status === 'will create').length)
const failed = computed(() => (preview.value || []).filter((p) => p.status === 'failed').length)
const noPlan = computed(() => (preview.value || []).filter((p) => p.status === 'no fee plan').length)
const already = computed(() => (preview.value || []).filter((p) => p.status === 'already invoiced').length)
async function run(commit) {
  busy.value = true; genErr.value = ''; genOk.value = ''; done.value = false
  try {
    const r = await $fetch('/api/admin/invoices-generate', { method:'POST', body:{ ...g, commit } })
    preview.value = r.preview
    if (commit) {
      done.value = true
      const made = r.preview.filter((p) => p.status === 'created').length
      if (made) genOk.value = t('inv.createdN', { n: made })
      if (failed.value) genErr.value = t('inv.failedN', { n: failed.value })
      await refresh()
    }
  } catch (e) { genErr.value = e?.data?.message || t('inv.couldNotGenerate') }
  finally { busy.value = false }
}

const cancelBusy = ref(null)
async function cancelInvoice(i) {
  const reason = prompt(t(i.status === 'PAID' ? 'inv.excludeReasonPaid' : 'inv.cancelReason', { no: i.invoice_no }))
  if (!reason?.trim()) return
  cancelBusy.value = i.id
  try { await $fetch('/api/admin/invoices/cancel', { method:'POST', body:{ id:i.id, cancel:true, reason } }); await refresh() }
  catch(e) { alert(e?.data?.message || t('inv.couldNotCancel')) }
  finally { cancelBusy.value = null }
}
async function restoreInvoice(i) {
  const reason = prompt(t('inv.restoreReason', { no: i.invoice_no }))
  if (!reason?.trim()) return
  cancelBusy.value = i.id
  try { await $fetch('/api/admin/invoices/cancel', { method:'POST', body:{ id:i.id, cancel:false, reason } }); await refresh() }
  catch(e) { alert(e?.data?.message || t('inv.couldNotRestore')) }
  finally { cancelBusy.value = null }
}
</script>
<template>
  <div class="space-y-4">
    <h1 class="text-xl font-semibold">{{ t('nav.invoices') }}</h1>

    <div class="grid sm:grid-cols-4 gap-4">
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('inv.billed') }}</div><div class="text-2xl font-semibold tnum mt-1">{{ money(data?.summary.billed) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('inv.collected') }}</div><div class="text-2xl font-semibold tnum mt-1 text-sc-success-700">{{ money(data?.summary.collected) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('inv.outstanding') }}</div><div class="text-2xl font-semibold tnum mt-1 text-sc-warning-700">{{ money(data?.summary.outstanding) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('inv.unpaid') }}</div><div class="text-2xl font-semibold tnum mt-1">{{ data?.summary.unpaid }}</div></div>
    </div>

    <section class="sc-card p-4">
      <h2 class="font-semibold mb-2">{{ t('inv.generate') }}</h2>
      <p class="sc-hint mb-3">{{ t('inv.generateHint') }}</p>
      <div class="flex gap-3 items-end flex-wrap">
        <div><label class="sc-label" for="mo">{{ t('inv.month') }}</label><input id="mo" v-model="g.month" type="number" min="1" max="12" class="sc-input w-24 tnum" /></div>
        <div><label class="sc-label" for="yr">{{ t('inv.year') }}</label><input id="yr" v-model="g.year" type="number" class="sc-input w-28 tnum" /></div>
        <button class="sc-btn-secondary" :disabled="busy" @click="run(false)">{{ t('centres.preview') }}</button>
        <button v-if="preview && willCreate" class="sc-btn-primary" :disabled="busy" @click="run(true)">
          {{ t('inv.createN', { n: willCreate }) }}
        </button>
      </div>
      <p v-if="genErr" class="mt-3 text-[13px] text-sc-danger-700">⚠ {{ genErr }}</p>
      <p v-if="genOk" class="mt-3 text-[13px] text-sc-success-700">✓ {{ genOk }}</p>
      <div v-if="preview && !willCreate && !done" class="mt-3 text-[13px] rounded-md bg-sc-honey-100 text-sc-n900 p-3 space-y-1">
        <p class="font-medium">{{ t('inv.nothingToCreate') }}</p>
        <p v-if="!preview.length">{{ t('inv.noActiveChildren') }}</p>
        <p v-if="noPlan">
          {{ t('inv.noPlanCount', { n: noPlan }) }}
          <NuxtLink to="/admin/fees" class="text-sc-orange-700 underline">{{ t('nav.feePlans') }}</NuxtLink>
        </p>
        <p v-if="already">{{ t('inv.alreadyCount', { n: already }) }}</p>
      </div>
      <div v-if="preview" class="mt-3 max-h-56 overflow-y-auto border border-sc-n200 rounded-md">
        <table class="sc-table">
          <thead><tr><th>{{ t('common.child') }}</th><th>{{ t('inv.feePlan') }}</th><th class="text-right">{{ t('feePlans.colAmount') }}</th><th>{{ t('inv.result') }}</th></tr></thead>
          <tbody>
            <tr v-for="(p,i) in preview" :key="i">
              <td>{{ p.child }}</td>
              <td class="text-sc-n500">
                {{ p.plan || (p.overtime_count ? '' : '—') }}
                <span v-if="p.overtime_count" class="sc-chip-warning ml-1">{{ t('inv.plusOvertime', { n: money(p.overtime) }) }}</span>
              </td>
              <td class="text-right tnum">{{ p.amount ? money(p.amount) : '—' }}</td>
              <td>
                <span :class="resultChip[p.status] || 'sc-chip-neutral'">{{ previewWord[p.status] ? t(previewWord[p.status]) : p.status }}</span>
                <div v-if="p.error" class="text-[12px] text-sc-danger-700 mt-0.5">{{ serverText(p.error, locale) }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="sc-card p-3">
      <label class="sc-label" for="st">{{ t('common.status') }}</label>
      <select id="st" v-model="status" class="sc-input max-w-xs">
        <option value="">{{ t('common.all') }}</option><option value="UNPAID">{{ t('invStatus.UNPAID') }}</option><option value="PARTIAL">{{ t('invStatus.PARTIAL') }}</option><option value="PAID">{{ t('invStatus.PAID') }}</option><option value="OVERDUE">{{ t('invStatus.OVERDUE') }}</option><option value="CANCELLED">{{ t('invStatus.CANCELLED') }}</option>
      </select>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>{{ t('pp.invoice') }}</th><th>{{ t('common.child') }}</th><th>{{ t('common.classroom') }}</th><th>{{ t('inv.period') }}</th><th>{{ t('inv.due') }}</th><th class="text-right">{{ t('pp.total') }}</th><th class="text-right">{{ t('inv.paid') }}</th><th>{{ t('common.status') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="i in data?.rows" :key="i.id" :class="i.status==='CANCELLED' && 'opacity-60'">
            <td class="font-medium text-sc-n900">{{ i.invoice_no }}</td>
            <td>{{ i.child }}</td>
            <td><span class="sc-chip-honey">{{ i.classroom }}</span></td>
            <td class="tnum">{{ i.period }}</td>
            <td class="tnum text-sc-n500">{{ new Date(i.due_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
            <td class="text-right tnum">{{ money(i.total) }}</td>
            <td class="text-right tnum">{{ money(i.paid) }}</td>
            <td>
              <span :class="chip[i.status]">{{ t('invStatus.' + i.status) }}</span>
              <span v-if="i.pending_payments" class="sc-chip-warning ml-1">{{ t('inv.toVerify', { n: i.pending_payments }) }}</span>
            </td>
            <td class="text-right whitespace-nowrap">
              <button v-if="i.status==='CANCELLED'" class="sc-btn-ghost text-[12px] px-2 h-8 text-sc-success-700" :disabled="cancelBusy===i.id" @click="restoreInvoice(i)">{{ t('inv.restore') }}</button>
              <button v-else class="sc-btn-ghost text-[12px] px-2 h-8 text-sc-danger-700" :disabled="cancelBusy===i.id" @click="cancelInvoice(i)">{{ i.status==='PAID' ? t('inv.exclude') : t('common.cancel') }}</button>
            </td>
          </tr>
          <tr v-if="!data?.rows?.length"><td colspan="9" class="text-center py-10 text-sc-n500">{{ t('inv.none') }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

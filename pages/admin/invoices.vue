<script setup>
definePageMeta({ title: 'Invoices' })
const status = ref('')
const { data, refresh } = await useFetch('/api/admin/invoices', { query: { status } })
const money = (n) => 'RM ' + Number(n||0).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
const now = new Date()
const g = reactive({ year: now.getFullYear(), month: now.getMonth()+1 })
const preview = ref(null); const busy = ref(false)
const chip = { PAID:'sc-chip-success', UNPAID:'sc-chip-warning', OVERDUE:'sc-chip-danger', PARTIAL:'sc-chip-warning', CANCELLED:'sc-chip-neutral', DRAFT:'sc-chip-neutral' }
async function run(commit) {
  busy.value = true
  try {
    const r = await $fetch('/api/admin/invoices-generate', { method:'POST', body:{ ...g, commit } })
    preview.value = r.preview
    if (commit) { preview.value = null; await refresh() }
  } finally { busy.value = false }
}

const cancelBusy = ref(null)
async function cancelInvoice(i) {
  const reason = prompt(`Reason for cancelling/excluding ${i.invoice_no}${i.status === 'PAID' ? ' (already paid)' : ''}? The parent will no longer see this invoice.`)
  if (!reason?.trim()) return
  cancelBusy.value = i.id
  try { await $fetch('/api/admin/invoices/cancel', { method:'POST', body:{ id:i.id, cancel:true, reason } }); await refresh() }
  catch(e) { alert(e?.data?.message || 'Could not cancel.') }
  finally { cancelBusy.value = null }
}
async function restoreInvoice(i) {
  const reason = prompt(`Reason for restoring ${i.invoice_no}? It will be visible to the parent again.`)
  if (!reason?.trim()) return
  cancelBusy.value = i.id
  try { await $fetch('/api/admin/invoices/cancel', { method:'POST', body:{ id:i.id, cancel:false, reason } }); await refresh() }
  catch(e) { alert(e?.data?.message || 'Could not restore.') }
  finally { cancelBusy.value = null }
}
</script>
<template>
  <div class="space-y-4">
    <h1 class="text-xl font-semibold">Invoices</h1>

    <div class="grid sm:grid-cols-4 gap-4">
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">Billed</div><div class="text-2xl font-semibold tnum mt-1">{{ money(data?.summary.billed) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">Collected</div><div class="text-2xl font-semibold tnum mt-1 text-sc-success-700">{{ money(data?.summary.collected) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">Outstanding</div><div class="text-2xl font-semibold tnum mt-1 text-sc-warning-700">{{ money(data?.summary.outstanding) }}</div></div>
      <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">Unpaid invoices</div><div class="text-2xl font-semibold tnum mt-1">{{ data?.summary.unpaid }}</div></div>
    </div>

    <section class="sc-card p-4">
      <h2 class="font-semibold mb-2">Generate monthly invoices</h2>
      <p class="sc-hint mb-3">One invoice per active child using the fee plan for their programme. Running it twice never double-bills — children already invoiced for that month are skipped.</p>
      <div class="flex gap-3 items-end flex-wrap">
        <div><label class="sc-label" for="mo">Month</label><input id="mo" v-model="g.month" type="number" min="1" max="12" class="sc-input w-24 tnum" /></div>
        <div><label class="sc-label" for="yr">Year</label><input id="yr" v-model="g.year" type="number" class="sc-input w-28 tnum" /></div>
        <button class="sc-btn-secondary" :disabled="busy" @click="run(false)">Preview</button>
        <button v-if="preview" class="sc-btn-primary" :disabled="busy" @click="run(true)">
          Create {{ preview.filter(p=>p.status==='will create').length }} invoice(s)
        </button>
      </div>
      <div v-if="preview" class="mt-3 max-h-56 overflow-y-auto border border-sc-n200 rounded-md">
        <table class="sc-table">
          <thead><tr><th>Child</th><th>Fee plan</th><th class="text-right">Amount</th><th>Result</th></tr></thead>
          <tbody>
            <tr v-for="(p,i) in preview" :key="i">
              <td>{{ p.child }}</td><td class="text-sc-n500">{{ p.plan || '—' }}</td>
              <td class="text-right tnum">{{ p.amount ? money(p.amount) : '—' }}</td>
              <td><span :class="p.status==='will create' ? 'sc-chip-success' : 'sc-chip-neutral'">{{ p.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="sc-card p-3">
      <label class="sc-label" for="st">Status</label>
      <select id="st" v-model="status" class="sc-input max-w-xs">
        <option value="">All</option><option>UNPAID</option><option>PARTIAL</option><option>PAID</option><option>OVERDUE</option><option>CANCELLED</option>
      </select>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>Invoice</th><th>Child</th><th>Classroom</th><th>Period</th><th>Due</th><th class="text-right">Total</th><th class="text-right">Paid</th><th>Status</th><th></th></tr></thead>
        <tbody>
          <tr v-for="i in data?.rows" :key="i.id" :class="i.status==='CANCELLED' && 'opacity-60'">
            <td class="font-medium text-sc-n900">{{ i.invoice_no }}</td>
            <td>{{ i.child }}</td>
            <td><span class="sc-chip-honey">{{ i.classroom }}</span></td>
            <td class="tnum">{{ i.period }}</td>
            <td class="tnum text-sc-n500">{{ new Date(i.due_on).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
            <td class="text-right tnum">{{ money(i.total) }}</td>
            <td class="text-right tnum">{{ money(i.paid) }}</td>
            <td>
              <span :class="chip[i.status]">{{ i.status.toLowerCase() }}</span>
              <span v-if="i.pending_payments" class="sc-chip-warning ml-1">{{ i.pending_payments }} to verify</span>
            </td>
            <td class="text-right whitespace-nowrap">
              <button v-if="i.status==='CANCELLED'" class="sc-btn-ghost text-[12px] px-2 h-8 text-sc-success-700" :disabled="cancelBusy===i.id" @click="restoreInvoice(i)">Restore</button>
              <button v-else class="sc-btn-ghost text-[12px] px-2 h-8 text-sc-danger-700" :disabled="cancelBusy===i.id" @click="cancelInvoice(i)">{{ i.status==='PAID' ? 'Exclude' : 'Cancel' }}</button>
            </td>
          </tr>
          <tr v-if="!data?.rows?.length"><td colspan="9" class="text-center py-10 text-sc-n500">No invoices yet. Generate them above.</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.payments' })
const status = ref('PENDING')
const { data: rows, refresh } = await useFetch('/api/admin/payments', { query: { status } })
const money = (n) => 'RM ' + Number(n||0).toFixed(2)
const busy = ref(null); const rejecting = ref(null); const reason = ref(''); const msg = ref('')
const chip = { PENDING:'sc-chip-warning', APPROVED:'sc-chip-success', REJECTED:'sc-chip-danger' }

async function approve(p) {
  busy.value = p.id
  try {
    const r = await $fetch('/api/admin/payments/verify', { method:'POST', body:{ id:p.id, approve:true } })
    msg.value = t('pay.approved', { receipt: r.receipt })
    await refresh()
  } finally { busy.value = null }
}
async function reject() {
  busy.value = rejecting.value.id
  try {
    await $fetch('/api/admin/payments/verify', { method:'POST', body:{ id:rejecting.value.id, approve:false, reason:reason.value } })
    msg.value = t('pay.rejected')
    rejecting.value = null; reason.value = ''
    await refresh()
  } finally { busy.value = null }
}
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('pay.title') }}</h1>
      <select v-model="status" class="sc-input w-44 ml-auto">
        <option value="PENDING">{{ t('payStatus.PENDING') }}</option><option value="APPROVED">{{ t('payStatus.APPROVED') }}</option>
        <option value="REJECTED">{{ t('payStatus.REJECTED') }}</option><option value="ALL">{{ t('common.all') }}</option>
      </select>
    </div>
    <p class="sc-hint">{{ t('pay.hint') }}</p>
    <p v-if="msg" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ msg }}</p>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>{{ t('pp.invoice') }}</th><th>{{ t('common.child') }}</th><th class="text-right">{{ t('feePlans.colAmount') }}</th><th>{{ t('pay.method') }}</th><th>{{ t('pay.reference') }}</th><th>{{ t('pay.paidOn') }}</th><th>{{ t('common.status') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="p in rows" :key="p.id">
            <td class="font-medium text-sc-n900">{{ p.invoice_no }}</td>
            <td>{{ p.child }}</td>
            <td class="text-right tnum font-semibold">{{ money(p.amount) }}</td>
            <td class="text-[12px] text-sc-n500">{{ t('payMethod.' + p.method) }}</td>
            <td class="tnum">{{ p.reference }}</td>
            <td class="tnum text-sc-n500">{{ new Date(p.paid_at).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</td>
            <td>
              <span :class="chip[p.status]">{{ t('payStatus.' + p.status) }}</span>
              <div v-if="p.receipt_no" class="text-[11px] text-sc-n500 tnum">
                {{ p.receipt_no }}
                <a :href="`/api/receipts/${p.id}`" :download="`${p.receipt_no}.pdf`"
                   class="text-sc-orange-700 hover:underline ml-1">PDF ↧</a>
              </div>
              <div v-if="p.rejection_reason" class="text-[11px] text-sc-danger-700">{{ p.rejection_reason }}</div>
            </td>
            <td class="text-right whitespace-nowrap">
              <template v-if="p.status==='PENDING'">
                <button class="sc-btn-ghost h-8" :disabled="busy===p.id" @click="rejecting = p">{{ t('common.reject') }}</button>
                <button class="sc-btn-primary h-8 ml-1" :disabled="busy===p.id" @click="approve(p)">{{ t('common.approve') }}</button>
              </template>
            </td>
          </tr>
          <tr v-if="!rows?.length"><td colspan="8" class="text-center py-10 text-sc-n500">{{ t('pay.none') }}</td></tr>
        </tbody>
      </table>
    </div>

    <div v-if="rejecting" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="rejecting=null">
      <div class="sc-card sc-modal p-5 w-full max-w-md space-y-3">
        <h2 class="font-semibold">{{ t('pay.rejectTitle') }}</h2>
        <p class="sc-hint">{{ rejecting.invoice_no }} — {{ rejecting.child }} — {{ money(rejecting.amount) }}</p>
        <div>
          <label class="sc-label" for="rr">{{ t('pay.reasonLabel') }}</label>
          <input id="rr" v-model="reason" class="sc-input" :placeholder="t('pay.reasonPlaceholder')" />
        </div>
        <div class="flex gap-2 justify-end">
          <button class="sc-btn-secondary" @click="rejecting=null">{{ t('common.cancel') }}</button>
          <button class="sc-btn-danger" :disabled="!reason.trim()" @click="reject">{{ t('pay.rejectBtn') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

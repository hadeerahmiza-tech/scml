<script setup>
const { t, dateLocale, locale } = useLang()
definePageMeta({ layout: 'family' })
const { data, refresh } = await useFetch('/api/parent/invoices')
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)
const paying = ref(null)
const f = reactive({ amount: '', method: 'DUITNOW', reference: '', paidAt: malaysiaToday() })
const busy = ref(false); const err = ref(''); const ok = ref('')

const methods = ['DUITNOW', 'FPX', 'EWALLET', 'CARD', 'BANK_TRANSFER']

// Fees for one child, or for all of them. Only offered to a family with more than one.
const forChild = ref('all')
const kidsBilled = computed(() => {
  const seen = new Map()
  for (const r of data.value?.rows || []) if (!seen.has(r.child_id)) seen.set(r.child_id, r.child_nickname || r.child)
  return [...seen].map(([id, name]) => ({ id, name }))
})
const shown = computed(() => (data.value?.rows || []).filter((r) => forChild.value === 'all' || r.child_id === forChild.value))
// Late-pickup charges the centre has set that are not on an invoice yet.
const upcoming = computed(() => (data.value?.upcoming || []).filter((c) => forChild.value === 'all' || c.child_id === forChild.value))
// Each branch collects into its own account, so "how to pay" is per branch: the branches
// of the invoices still to pay among those shown (or all shown, when everything is paid).
const branches = computed(() => {
  const open = shown.value.filter((r) => r.status !== 'PAID')
  const m = new Map()
  for (const r of (open.length ? open : shown.value)) if (!m.has(r.centre.id)) m.set(r.centre.id, { ...r.centre, bank: r.bank })
  return [...m.values()]
})
const branchTag = (c) => c.color ? { borderColor: c.color, color: c.color } : {}
const many = computed(() => new Set((data.value?.upcoming || []).map((c) => c.child_id)).size > 1 || kidsBilled.value.length > 1)
const owing = computed(() => shown.value
  .filter((r) => ['UNPAID', 'OVERDUE', 'PARTIAL'].includes(r.status))
  .reduce((n, r) => n + (r.total - r.paid), 0))
const statusChip = { PAID:'sc-chip-success', UNPAID:'sc-chip-warning', OVERDUE:'sc-chip-danger', PARTIAL:'sc-chip-warning', CANCELLED:'sc-chip-neutral' }

function open(inv) {
  paying.value = inv
  f.amount = (inv.total - inv.paid).toFixed(2)
  f.reference = ''; err.value = ''
}
async function submit() {
  err.value = ''; busy.value = true
  try {
    await $fetch('/api/parent/payments', { method: 'POST', body: { invoiceId: paying.value.id, ...f } })
    ok.value = t('fees.thanks')
    paying.value = null
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('fees.couldNotSubmit') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('nav.fees') }}</h1>
      <p class="sc-hint">{{ t('fees.sub') }}</p>
    </div>

    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3" style="border-radius:12px">✓ {{ ok }}</p>

    <section v-if="branches.length" class="sc-card p-4 space-y-3" style="border-radius:12px">
      <h2 class="font-brand text-lg text-sc-ink">{{ t('fees.howToPay') }}</h2>
      <p v-if="branches.length > 1" class="text-[13px] text-sc-n700">{{ t('fees.severalBranches') }}</p>
      <div v-for="c in branches" :key="c.id" :class="branches.length > 1 && 'border-t border-sc-n200 pt-3'">
        <h3 class="text-[14px] font-semibold mb-1" :style="c.color ? { color: c.color } : {}">{{ t('fees.payTo', { name: c.name }) }}</h3>
        <BankDetails :bank="c.bank" />
      </div>
      <p class="sc-hint">{{ t('fees.payHint') }}</p>
    </section>

    <!-- Filter: all children, or one -->
    <div v-if="kidsBilled.length > 1" class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('fees.showFor')">
      <span class="text-[13px] text-sc-n500">{{ t('fees.showFor') }}</span>
      <button type="button" class="px-3 py-1.5 rounded-full border text-[13px]"
              :class="forChild === 'all' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'bg-white border-sc-n300 text-sc-n700'"
              :aria-pressed="forChild === 'all'" @click="forChild = 'all'">{{ t('fees.allChildren') }}</button>
      <button v-for="k in kidsBilled" :key="k.id" type="button" class="px-3 py-1.5 rounded-full border text-[13px]"
              :class="forChild === k.id ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'bg-white border-sc-n300 text-sc-n700'"
              :aria-pressed="forChild === k.id" @click="forChild = k.id">{{ k.name }}</button>
    </div>
    <p v-if="data?.rows?.length" class="text-[13px] text-sc-n700">
      {{ t('fees.owingShown', { amount: money(owing) }) }}
    </p>

    <section v-if="upcoming.length" class="sc-card p-4 border-sc-warning-700" style="border-radius:12px">
      <h2 class="font-brand text-lg text-sc-ink">{{ t('fees.upcomingTitle') }}</h2>
      <p class="sc-hint mb-2">{{ t('fees.upcomingHint') }}</p>
      <ul class="text-[13px] text-sc-n700 divide-y divide-sc-n200">
        <li v-for="c in upcoming" :key="c.id" class="flex justify-between gap-3 py-1.5">
          <span>
            <span v-if="many" class="font-medium text-sc-n900">{{ c.child_nickname }} · </span>
            {{ new Date(c.date).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) }}
            · {{ t('fees.otLine', { n: c.minutes_late }) }}
          </span>
          <span class="tnum font-medium">{{ money(c.amount) }}</span>
        </li>
      </ul>
    </section>

    <section class="space-y-3">
      <article v-for="i in shown" :key="i.id" class="sc-card p-4" style="border-radius:12px">
        <div class="flex items-start gap-2 flex-wrap">
          <div>
            <div class="font-semibold text-sc-n900">{{ i.child }}</div>
            <span class="inline-block mt-0.5 mb-0.5 px-2 py-0.5 rounded-full border text-[11px] font-medium border-sc-n300 text-sc-n700"
                  :style="branchTag(i.centre)">{{ t('fees.issuedBy', { name: i.centre.name }) }}</span>
            <div class="text-[12px] text-sc-n500">{{ i.invoice_no }} · {{ i.period }} · {{ t('fees.due') }} {{ new Date(i.due_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
          </div>
          <div class="ml-auto text-right">
            <div class="text-xl font-semibold tnum">{{ money(i.total) }}</div>
            <span :class="statusChip[i.status]">{{ t('invStatus.' + i.status) }}</span>
          </div>
        </div>
        <ul class="text-[13px] text-sc-n700 mt-2 border-t border-sc-n200 pt-2">
          <li v-for="(it,j) in i.items" :key="j" class="flex justify-between"><span>{{ serverText(it.label, locale) }}</span><span class="tnum">{{ money(it.amount) }}</span></li>
        </ul>

        <div v-for="p in i.payments" :key="p.id" class="mt-2 text-[13px] rounded-md p-2"
             :class="p.status==='APPROVED' ? 'bg-[#E8F5EF]' : p.status==='REJECTED' ? 'bg-[#FCEAE7]' : 'bg-sc-honey-100'">
          <div class="flex justify-between">
            <span>{{ money(p.amount) }} · {{ t('payMethod.' + p.method) }} · {{ t('fees.ref') }} {{ p.reference }}</span>
            <strong>{{ p.status === 'PENDING' ? t('fees.waitingOffice') : t('payStatus.' + p.status) }}</strong>
          </div>
          <div v-if="p.receipt_no" class="flex items-center justify-between gap-2 mt-1">
            <span class="text-sc-success-700">{{ t('fees.receipt') }} {{ p.receipt_no }}</span>
            <a :href="`/api/receipts/${p.id}`" :download="`${p.receipt_no}.pdf`"
               class="sc-btn-secondary h-8 px-3 text-[13px]">↧ {{ t('fees.downloadReceipt') }}</a>
          </div>
          <div v-if="p.rejection_reason" class="text-sc-danger-700">{{ p.rejection_reason }}</div>
        </div>

        <button v-if="i.status !== 'PAID' && !i.payments.some(p => p.status==='PENDING')"
                class="sc-btn-primary w-full mt-3" @click="open(i)">{{ t('fees.iHavePaid') }}</button>
      </article>
      <p v-if="data?.rows?.length && !shown.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">{{ t('fees.noneForChild') }}</p>
      <p v-if="!data?.rows?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">{{ t('fees.noInvoices') }}</p>
    </section>

    <div v-if="paying" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50" @click.self="paying=null">
      <div class="sc-card sc-modal p-5 w-full max-w-sm space-y-3" style="border-radius:12px">
        <h2 class="font-brand text-xl text-sc-ink">{{ t('fees.tellUs') }}</h2>
        <p class="sc-hint">{{ paying.invoice_no }} — {{ paying.child }}</p>
        <div class="rounded-md bg-sc-n50 p-3">
          <h3 class="text-[13px] font-semibold mb-1" :style="paying.centre.color ? { color: paying.centre.color } : {}">{{ t('fees.payTo', { name: paying.centre.name }) }}</h3>
          <BankDetails :bank="paying.bank" />
        </div>
        <div><label class="sc-label" for="am">{{ t('fees.amountPaid') }} <RequiredTag /></label><input id="am" v-model="f.amount" required class="sc-input tnum" inputmode="decimal" /></div>
        <div>
          <label class="sc-label" for="me">{{ t('fees.howPaid') }} <RequiredTag /></label>
          <select id="me" v-model="f.method" class="sc-input" required><option v-for="m in methods" :key="m" :value="m">{{ t('payMethod.' + m) }}</option></select>
        </div>
        <div><label class="sc-label" for="rf">{{ t('fees.reference') }} <RequiredTag /></label><input id="rf" v-model="f.reference" required class="sc-input" :placeholder="t('fees.fromBankApp')" /></div>
        <div><label class="sc-label" for="pd">{{ t('fees.datePaid') }} <RequiredTag /></label><input id="pd" v-model="f.paidAt" type="date" class="sc-input" required /></div>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="flex gap-2">
          <button class="sc-btn-secondary flex-1" @click="paying=null">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary flex-1" :disabled="busy || !f.reference.trim() || !(Number(f.amount) > 0) || !f.paidAt" @click="submit">{{ t('common.submit') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

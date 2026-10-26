<script setup>
definePageMeta({ layout: 'family' })
const { data, refresh } = await useFetch('/api/parent/invoices')
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)
const paying = ref(null)
const f = reactive({ amount: '', method: 'DUITNOW', reference: '', paidAt: new Date().toISOString().slice(0,10) })
const busy = ref(false); const err = ref(''); const ok = ref('')

const methods = [['DUITNOW','DuitNow'],['FPX','Online banking / FPX'],['EWALLET','E-wallet'],['CARD','Card'],['BANK_TRANSFER','Bank transfer']]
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
    ok.value = 'Thank you. The office will check your reference and confirm — you will get a notification.'
    paying.value = null
    await refresh()
  } catch (e) { err.value = e?.data?.message || 'Could not submit.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">Fees</h1>
      <p class="sc-hint">Pay using the details below, then tell us the reference so we can match it.</p>
    </div>

    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3" style="border-radius:12px">✓ {{ ok }}</p>

    <section class="sc-card p-4" style="border-radius:12px">
      <h2 class="font-brand text-lg text-sc-ink mb-2">How to pay</h2>
      <dl class="text-[14px] space-y-1">
        <div class="flex justify-between"><dt class="text-sc-n500">Bank</dt><dd class="font-medium">{{ data?.bank?.bank_name }}</dd></div>
        <div class="flex justify-between"><dt class="text-sc-n500">Account name</dt><dd class="font-medium">{{ data?.bank?.bank_holder }}</dd></div>
        <div class="flex justify-between"><dt class="text-sc-n500">Account number</dt><dd class="font-medium tnum">{{ data?.bank?.bank_account }}</dd></div>
        <div class="flex justify-between"><dt class="text-sc-n500">DuitNow</dt><dd class="font-medium tnum">{{ data?.bank?.duitnow }}</dd></div>
      </dl>
      <p class="sc-hint mt-2">Payment is made in your own banking app. This page only records what you paid so the office can confirm it.</p>
    </section>

    <section class="space-y-3">
      <article v-for="i in data?.rows" :key="i.id" class="sc-card p-4" style="border-radius:12px">
        <div class="flex items-start gap-2 flex-wrap">
          <div>
            <div class="font-semibold text-sc-n900">{{ i.child }}</div>
            <div class="text-[12px] text-sc-n500">{{ i.invoice_no }} · {{ i.period }} · due {{ new Date(i.due_on).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
          </div>
          <div class="ml-auto text-right">
            <div class="text-xl font-semibold tnum">{{ money(i.total) }}</div>
            <span :class="statusChip[i.status]">{{ i.status.toLowerCase() }}</span>
          </div>
        </div>
        <ul class="text-[13px] text-sc-n700 mt-2 border-t border-sc-n200 pt-2">
          <li v-for="(it,j) in i.items" :key="j" class="flex justify-between"><span>{{ it.label }}</span><span class="tnum">{{ money(it.amount) }}</span></li>
        </ul>

        <div v-for="p in i.payments" :key="p.id" class="mt-2 text-[13px] rounded-md p-2"
             :class="p.status==='APPROVED' ? 'bg-[#E8F5EF]' : p.status==='REJECTED' ? 'bg-[#FCEAE7]' : 'bg-sc-honey-100'">
          <div class="flex justify-between">
            <span>{{ money(p.amount) }} · {{ p.method.replace('_',' ').toLowerCase() }} · ref {{ p.reference }}</span>
            <strong>{{ p.status === 'PENDING' ? 'waiting for the office' : p.status.toLowerCase() }}</strong>
          </div>
          <div v-if="p.receipt_no" class="flex items-center justify-between gap-2 mt-1">
            <span class="text-sc-success-700">Receipt {{ p.receipt_no }}</span>
            <a :href="`/api/receipts/${p.id}`" :download="`${p.receipt_no}.pdf`"
               class="sc-btn-secondary h-8 px-3 text-[13px]">↧ Download receipt (PDF)</a>
          </div>
          <div v-if="p.rejection_reason" class="text-sc-danger-700">{{ p.rejection_reason }}</div>
        </div>

        <button v-if="i.status !== 'PAID' && !i.payments.some(p => p.status==='PENDING')"
                class="sc-btn-primary w-full mt-3" @click="open(i)">I have paid this</button>
      </article>
      <p v-if="!data?.rows?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">No invoices yet.</p>
    </section>

    <div v-if="paying" class="fixed inset-0 bg-black/50 grid place-items-center p-4 z-50" @click.self="paying=null">
      <div class="sc-card p-5 w-full max-w-sm space-y-3" style="border-radius:12px">
        <h2 class="font-brand text-xl text-sc-ink">Tell us about your payment</h2>
        <p class="sc-hint">{{ paying.invoice_no }} — {{ paying.child }}</p>
        <div><label class="sc-label" for="am">Amount paid</label><input id="am" v-model="f.amount" class="sc-input tnum" inputmode="decimal" /></div>
        <div>
          <label class="sc-label" for="me">How did you pay?</label>
          <select id="me" v-model="f.method" class="sc-input"><option v-for="m in methods" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
        </div>
        <div><label class="sc-label" for="rf">Transaction reference</label><input id="rf" v-model="f.reference" class="sc-input" placeholder="From your banking app" /></div>
        <div><label class="sc-label" for="pd">Date paid</label><input id="pd" v-model="f.paidAt" type="date" class="sc-input" /></div>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="flex gap-2">
          <button class="sc-btn-secondary flex-1" @click="paying=null">Cancel</button>
          <button class="sc-btn-primary flex-1" :disabled="busy || !f.reference.trim()" @click="submit">Submit</button>
        </div>
      </div>
    </div>
  </div>
</template>

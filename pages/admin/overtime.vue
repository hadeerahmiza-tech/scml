<script setup>
definePageMeta({ title: 'nav.overtime' })
const { t, dateLocale } = useLang()
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)
const ok = ref(''); const err = ref('')
function flash(msg) { ok.value = msg; setTimeout(() => (ok.value = ''), 2500) }

// ── Prices: each branch sets its own closing time and late-pickup prices ──
const { centres, multi: multiBranch, soleCentreId } = await useCentres()
const centreId = ref(soleCentreId.value || '')
watch(soleCentreId, (id) => { if (id && !centreId.value) centreId.value = id })

const policy = reactive({ enabled: false, closing_time: '18:30', tiers: [] })
const loadedJson = ref('')
const policyBusy = ref(false); const policyErr = ref('')
async function loadPolicy() {
  policyErr.value = ''
  if (!centreId.value) { loadedJson.value = ''; return }
  try {
    const p = await $fetch('/api/admin/overtime/policy', { query: { centreId: centreId.value } })
    policy.enabled = p.enabled; policy.closing_time = p.closing_time
    policy.tiers = p.tiers.map((x) => ({ ...x }))
    loadedJson.value = JSON.stringify(policy)
  } catch (e) { policyErr.value = e?.data?.message || t('ot.couldNotLoad') }
}
watch(centreId, loadPolicy, { immediate: true })
const policyChanged = computed(() => !!loadedJson.value && JSON.stringify(policy) !== loadedJson.value)

function addTier() {
  const last = policy.tiers[policy.tiers.length - 1]
  policy.tiers.push(last ? { minutes: last.minutes + 5, amount: last.amount + 5 } : { minutes: 10, amount: 10 })
}
async function savePolicy() {
  policyErr.value = ''; policyBusy.value = true
  try {
    const body = {
      centreId: centreId.value, enabled: policy.enabled, closing_time: policy.closing_time,
      tiers: policy.tiers.map((x) => ({ minutes: Number(x.minutes), amount: Number(x.amount) })),
    }
    const p = await $fetch('/api/admin/overtime/policy', { method: 'PUT', body })
    policy.tiers = p.tiers.map((x) => ({ ...x }))
    loadedJson.value = JSON.stringify(policy)
    flash(t('people.saved'))
  } catch (e) { policyErr.value = e?.data?.message || t('cp.couldNotSave') }
  finally { policyBusy.value = false }
}
// Worked examples under the prices, so the "highest step reached" rule is plain to see.
const examples = computed(() => {
  const ts = [...policy.tiers].filter((x) => Number(x.minutes) > 0).sort((a, b) => a.minutes - b.minutes)
  if (!ts.length) return []
  const priceFor = (m) => ts.reduce((amt, x) => (m >= x.minutes ? Number(x.amount) : amt), 0)
  const mins = [...new Set([Math.max(1, ts[0].minutes - 1), ts[0].minutes + 2, ts[ts.length - 1].minutes + 30])]
  return mins.map((m) => ({ m, amt: priceFor(m) }))
})

// ── Late pickups ──
const filter = ref('PENDING')
const { data: rows, refresh } = await useFetch('/api/admin/overtime', {
  query: computed(() => ({ status: filter.value === 'ALL' ? undefined : filter.value })),
})
const { badges } = useBadges()
const amounts = reactive({})
watch(rows, (rs) => { for (const r of rs || []) amounts[r.id] = r.amount }, { immediate: true })
const busy = ref(null)

async function decide(r, decision) {
  err.value = ''
  let note = null
  if (decision === 'WAIVE') {
    note = prompt(t('ot.waiveReason', { name: r.child_nickname || r.child }))
    if (note === null) return
  }
  busy.value = r.id
  try {
    await $fetch('/api/admin/overtime/decide', { method: 'POST', body: { id: r.id, decision, amount: amounts[r.id], note } })
    flash(decision === 'CHARGE' ? t('ot.chargedDone') : t('ot.waivedDone'))
    // Everything, so the sidebar's red dot drops along with the row.
    await refreshNuxtData()
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = null }
}

const chip = { PENDING: 'sc-chip-warning', CHARGED: 'sc-chip-danger', WAIVED: 'sc-chip-neutral' }
const time = (d) => new Date(d).toLocaleTimeString(dateLocale.value, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
const day = (d) => new Date(d).toLocaleDateString(dateLocale.value, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
</script>

<template>
  <div class="space-y-4 max-w-5xl">
    <div>
      <h1 class="text-xl font-semibold">{{ t('ot.title') }}</h1>
      <p class="sc-hint">{{ t('ot.hint') }}</p>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <!-- Prices -->
    <section class="sc-card p-4 space-y-4 max-w-2xl">
      <div class="flex items-start gap-4">
        <div class="min-w-0 flex-1">
          <h2 class="font-semibold text-sc-n900">{{ t('ot.pricesTitle') }}</h2>
          <p class="sc-hint mt-1">{{ t('ot.pricesHint') }}</p>
        </div>
        <button v-if="centreId"
          class="relative w-12 h-7 rounded-full shrink-0 transition-colors"
          :class="policy.enabled ? 'bg-sc-orange-700' : 'bg-sc-n300'"
          role="switch" :aria-checked="policy.enabled" :aria-label="t('ot.chargeLate')"
          @click="policy.enabled = !policy.enabled">
          <span class="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform"
                :class="policy.enabled ? 'translate-x-5' : 'translate-x-0.5'" />
        </button>
      </div>

      <BranchPicker v-if="multiBranch" v-model="centreId" :centres="centres" id="ot-branch" class="max-w-xs" />
      <p v-if="policyErr" class="text-[13px] text-sc-danger-700">⚠ {{ policyErr }}</p>

      <template v-if="centreId">
        <p class="text-[13px]" :class="policy.enabled ? 'text-sc-success-700' : 'text-sc-n500'">
          {{ policy.enabled ? t('ot.isOn') : t('ot.isOff') }}
        </p>

        <div>
          <label class="sc-label" for="ot-close">{{ t('ot.closingTime') }}</label>
          <input id="ot-close" v-model="policy.closing_time" type="time" class="sc-input w-36 tnum" />
        </div>

        <div class="space-y-2">
          <h3 class="text-sm font-medium text-sc-n700">{{ t('ot.priceSteps') }}</h3>
          <div v-for="(x, i) in policy.tiers" :key="i" class="flex flex-wrap items-center gap-2 text-[14px]">
            <span class="text-sc-n500">{{ t('ot.lateBy') }}</span>
            <input v-model.number="x.minutes" type="number" min="1" max="720" step="1" class="sc-input w-20 tnum"
                   :aria-label="t('ot.minutesLate')" />
            <span class="text-sc-n500">{{ t('ot.minOrMore') }} →</span>
            <span class="text-sc-n500">RM</span>
            <input v-model.number="x.amount" type="number" min="0.01" step="0.01" class="sc-input w-24 tnum"
                   :aria-label="t('ot.amountRm')" />
            <button type="button" class="sc-btn-ghost h-9 px-2 text-sc-danger-700"
                    :aria-label="t('common.remove')" @click="policy.tiers.splice(i, 1)">✕</button>
          </div>
          <p v-if="!policy.tiers.length" class="sc-hint">{{ t('ot.noSteps') }}</p>
          <button type="button" class="sc-btn-secondary h-9" :disabled="policy.tiers.length >= 20" @click="addTier">+ {{ t('ot.addStep') }}</button>
        </div>

        <ul v-if="examples.length" class="text-[13px] text-sc-n700 bg-sc-n50 rounded-md p-3 space-y-0.5">
          <li class="text-sc-n500">{{ t('ot.examples') }}</li>
          <li v-for="e in examples" :key="e.m">
            {{ t('ot.exampleLine', { n: e.m }) }} → <strong>{{ e.amt ? money(e.amt) : t('ot.noCharge') }}</strong>
          </li>
          <li class="text-sc-n500 pt-1">{{ t('ot.lastStepNote') }}</li>
        </ul>

        <button class="sc-btn-primary h-9" :disabled="policyBusy || !policyChanged" @click="savePolicy">{{ t('common.save') }}</button>
      </template>
    </section>

    <!-- Late pickups -->
    <section class="space-y-3">
      <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('common.status')">
        <h2 class="font-semibold text-sc-n900 mr-2">{{ t('ot.latePickups') }}</h2>
        <button v-for="f in ['PENDING', 'CHARGED', 'WAIVED', 'ALL']" :key="f" type="button"
                class="px-3 py-1.5 rounded-full border text-[13px]"
                :class="filter === f ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'bg-white border-sc-n300 text-sc-n700'"
                :aria-pressed="filter === f" @click="filter = f">
          {{ t('ot.filter' + f) }}<span v-if="f === 'PENDING' && badges?.overtime"> ({{ badges.overtime }})</span>
        </button>
      </div>

      <div class="sc-card overflow-x-auto">
        <table class="sc-table">
          <thead>
            <tr>
              <th>{{ t('common.date') }}</th><th>{{ t('common.child') }}</th>
              <th v-if="multiBranch">{{ t('common.branch') }}</th>
              <th>{{ t('ot.pickedUp') }}</th><th class="text-right">{{ t('ot.late') }}</th>
              <th class="text-right">{{ t('feePlans.colAmount') }}</th><th>{{ t('common.status') }}</th><th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id">
              <td class="tnum whitespace-nowrap">{{ day(r.date) }}</td>
              <td>
                <div class="font-medium text-sc-n900">{{ r.child }}</div>
                <div v-if="r.classroom" class="text-[12px] text-sc-n500">{{ r.classroom }}</div>
              </td>
              <td v-if="multiBranch" class="text-sc-n500">{{ r.centre }}</td>
              <td class="whitespace-nowrap">
                <div class="tnum">{{ time(r.checked_out_at) }} <span class="text-sc-n500 text-[12px]">({{ t('ot.closes', { time: r.closing_time }) }})</span></div>
                <div v-if="r.picked_up_by" class="text-[12px] text-sc-n500">{{ t('ot.by', { name: r.picked_up_by }) }}</div>
              </td>
              <td class="text-right tnum whitespace-nowrap">{{ t('ot.minutes', { n: r.minutes_late }) }}</td>
              <td class="text-right tnum whitespace-nowrap">
                <div v-if="!r.invoice_no && r.status !== 'WAIVED'" class="inline-flex items-center gap-1">
                  <span class="text-sc-n500">RM</span>
                  <input v-model.number="amounts[r.id]" type="number" min="0.01" step="0.01" class="sc-input w-24 h-8 tnum text-right"
                         :aria-label="t('ot.amountFor', { name: r.child })" />
                </div>
                <span v-else :class="r.status === 'WAIVED' && 'line-through text-sc-n500'">{{ money(r.amount) }}</span>
              </td>
              <td>
                <span :class="chip[r.status]">{{ t('ot.status' + r.status) }}</span>
                <div v-if="r.invoice_no" class="text-[12px] text-sc-n500 mt-0.5">{{ t('ot.onInvoice', { no: r.invoice_no }) }}</div>
                <div v-else-if="r.status === 'CHARGED'" class="text-[12px] text-sc-n500 mt-0.5">{{ t('ot.nextInvoice') }}</div>
                <div v-if="r.decided_by" class="text-[12px] text-sc-n500">{{ t('ot.by', { name: r.decided_by }) }}</div>
                <div v-if="r.note" class="text-[12px] text-sc-n500 max-w-[16rem]">{{ r.note }}</div>
              </td>
              <td class="text-right whitespace-nowrap">
                <template v-if="!r.invoice_no">
                  <button v-if="r.status !== 'CHARGED' || Number(amounts[r.id]) !== r.amount"
                          class="sc-btn-primary h-8 px-3 text-[13px]" :disabled="busy === r.id" @click="decide(r, 'CHARGE')">
                    {{ r.status === 'CHARGED' ? t('ot.updateCharge') : t('ot.charge') }}
                  </button>
                  <button v-if="r.status !== 'WAIVED'" class="sc-btn-ghost h-8 px-3 text-[13px] ml-1"
                          :disabled="busy === r.id" @click="decide(r, 'WAIVE')">{{ t('ot.waive') }}</button>
                </template>
              </td>
            </tr>
            <tr v-if="!rows?.length">
              <td :colspan="multiBranch ? 8 : 7" class="text-center py-10 text-sc-n500">
                {{ filter === 'PENDING' ? t('ot.noneWaiting') : t('ot.none') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

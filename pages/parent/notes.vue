<script setup>
definePageMeta({ layout: 'family' })
const route = useRoute()
const { t, dateLocale } = useLang()
const { data: d } = await useFetch('/api/parent/dashboard')
const { data: memos, refresh } = await useFetch('/api/parent/memos')
const kids = computed(() => d.value?.children || [])

const types = computed(() => [
  { v: 'EARLY_PICKUP', label: t('notes.earlyPickup') },
  { v: 'CLOTHING', label: t('notes.clothing') },
  { v: 'LATE_DROPOFF', label: t('notes.lateDropoff') },
  { v: 'MEDICATION', label: t('notes.medication') },
  { v: 'DIET', label: t('notes.diet') },
  { v: 'ABSENCE', label: t('notes.absence') },
  { v: 'GENERAL', label: t('notes.general') },
])
// The child chosen on another parent screen carries over, and choosing one here switches
// the colours to their branch.
const { childId } = useBrand()
const f = reactive({
  childId: Number(route.query.child) || childId.value || null,
  type: 'EARLY_PICKUP', body: '', pickupTime: '', pickupBy: '',
  forDate: malaysiaToday(),
})
watchEffect(() => { if (!f.childId && kids.value.length) f.childId = kids.value[0].id })
watch(() => f.childId, (id) => { if (id) childId.value = id }, { immediate: true })
const busy = ref(false); const ok = ref(''); const err = ref('')
const hint = computed(() => types.value.find(x => x.v === f.type)?.hint)

async function send() {
  ok.value = ''; err.value = ''; busy.value = true
  try {
    const r = await $fetch('/api/parent/memos', { method: 'POST', body: { ...f } })
    ok.value = t('pnotes.sent', { n: r.notified })
    f.body = ''; f.pickupTime = ''; f.pickupBy = ''
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('pnotes.couldNotSend') }
  finally { busy.value = false }
}
const statusChip = { NEW: 'sc-chip-warning', ACKNOWLEDGED: 'sc-chip-success', DONE: 'sc-chip-neutral' }
const statusWord = computed(() => ({ NEW: t('notes.sent'), ACKNOWLEDGED: t('notes.seenByStaff'), DONE: t('notes.done') }))
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('notes.title') }}</h1>
      <p class="sc-hint">{{ t('notes.sub') }}</p>
    </div>

    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3" style="border-radius:12px">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3" style="border-radius:12px">⚠ {{ err }}</p>

    <section class="sc-card p-4 space-y-3" style="border-radius:12px">
      <div v-if="kids.length > 1">
        <label class="sc-label" for="kid">{{ t('notes.whichChild') }} <RequiredTag /></label>
        <select id="kid" v-model="f.childId" class="sc-input" required>
          <option v-for="k in kids" :key="k.id" :value="k.id">{{ k.nickname }} — {{ k.classroom }}</option>
        </select>
      </div>

      <div>
        <span class="sc-label">{{ t('notes.whatAbout') }} <RequiredTag /></span>
        <div class="flex flex-wrap gap-2">
          <button v-for="t in types" :key="t.v" type="button"
            class="px-3 py-1.5 rounded-full text-[13px] border"
            :class="f.type===t.v ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300 text-sc-n700'"
            @click="f.type = t.v">{{ t.label }}</button>
        </div>
        <p v-if="hint" class="sc-hint mt-1.5">{{ hint }}</p>
      </div>

      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="fd">{{ t('notes.forDay') }} <RequiredTag /></label><input id="fd" v-model="f.forDate" type="date" class="sc-input" required /></div>
        <div v-if="f.type==='EARLY_PICKUP'">
          <label class="sc-label" for="pt">{{ t('notes.pickupTime') }}</label>
          <input id="pt" v-model="f.pickupTime" type="time" class="sc-input tnum" />
        </div>
      </div>
      <div v-if="f.type==='EARLY_PICKUP'">
        <label class="sc-label" for="pb">{{ t('notes.whoCollecting') }}</label>
        <input id="pb" v-model="f.pickupBy" class="sc-input" :placeholder="t('pnotes.blankIfYou')" />
      </div>

      <div>
        <label class="sc-label" for="bd">{{ t('notes.yourNote') }} <RequiredTag /></label>
        <textarea id="bd" v-model="f.body" required rows="3" class="sc-input h-auto py-2"
                  :placeholder="t('pnotes.notePlaceholder')" />
      </div>

      <p v-if="!f.body.trim() || !f.childId || !f.forDate" class="sc-hint text-center">{{ t('common.fillRequired') }}</p>
      <button class="sc-btn-primary w-full" :disabled="busy || !f.body.trim() || !f.childId || !f.forDate" @click="send">
        {{ busy ? t('common.sending') : t('notes.sendToTeacher') }}
      </button>
    </section>

    <section>
      <h2 class="font-brand text-lg text-sc-ink mb-2">{{ t('notes.notesSent') }}</h2>
      <ul class="space-y-2">
        <li v-for="m in memos" :key="m.id" class="sc-card p-3" style="border-radius:12px">
          <div class="flex items-center gap-2 flex-wrap mb-1">
            <span class="sc-chip-honey">{{ t('memoType.' + m.type) }}</span>
            <span class="text-[13px] font-medium text-sc-n900">{{ m.child.nickname || m.child.full_name }}</span>
            <span class="text-[12px] text-sc-n500">{{ new Date(m.for_date).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
            <span :class="statusChip[m.status]" class="ml-auto">{{ statusWord[m.status] }}</span>
          </div>
          <p class="text-[13px] text-sc-n700">{{ m.body }}</p>
          <p v-if="m.pickup_time" class="text-[13px] text-sc-warning-700 mt-1">{{ t(m.pickup_by ? 'pnotes.pickupAtBy' : 'pnotes.pickupAt', { time: m.pickup_time, who: m.pickup_by }) }}</p>
          <p v-if="m.staff_reply" class="text-[13px] bg-sc-n50 rounded-md p-2 mt-2">
            <strong>{{ t('pnotes.centre') }}</strong> {{ m.staff_reply }}
          </p>
        </li>
        <li v-if="!memos?.length" class="sc-card p-6 text-center text-sc-n500 text-[13px]" style="border-radius:12px">
          {{ t('notes.noneSent') }}
        </li>
      </ul>
    </section>
  </div>
</template>
